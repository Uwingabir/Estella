from datetime import datetime, timezone
from flask import Blueprint, request, jsonify, current_app
from app.extensions import db
from app.models import Business, AIConversation, AIMessage, AIPendingAction
from app.utils.auth import auth_required, get_current_user
from app.services.ai_assistant import (
    handle_stella_message,
    execute_confirmed_action,
    collect_live_business_context,
)

ai_bp = Blueprint("ai", __name__, url_prefix="/api/ai")


@ai_bp.route("/status", methods=["GET"])
@auth_required(permission="use_ai_assistant")
def ai_status():
    user = get_current_user()
    include_sample = request.args.get("include_sample", "true").lower() != "false"
    ctx = collect_live_business_context(user.business_id, include_sample=include_sample)
    llm_mode = "gemini" if current_app.config.get("GEMINI_API_KEY") else (
        "openai" if current_app.config.get("OPENAI_API_KEY") else "built-in-db-analytics"
    )
    return jsonify({
        "assistant_name": "Stella",
        "persona": "Estella Bakery Virtual Business Partner",
        "llm_mode": llm_mode,
        "can_execute_actions": user.has_permission("ai_execute_actions"),
        "quick_insights": {
            "daily_sales": ctx["daily"]["total_revenue"],
            "monthly_net_profit": ctx["monthly"]["net_profit"],
            "low_stock_critical": len([r for r in ctx["restock_recommendations"] if r["urgency"] == "critical"]),
            "expense_anomalies": len(ctx["expense_anomalies"]),
            "forecast_7d_total": ctx["sales_forecast_7d"]["predicted_total"],
            "pending_balances": ctx["orders_summary"]["total_outstanding_payments"],
        },
    })


@ai_bp.route("/conversations", methods=["GET"])
@auth_required(permission="use_ai_assistant")
def list_conversations():
    user = get_current_user()
    convs = (
        AIConversation.query.filter_by(business_id=user.business_id, user_id=user.id)
        .order_by(AIConversation.updated_at.desc())
        .limit(20)
        .all()
    )
    return jsonify({"conversations": [c.to_dict(include_messages=True) for c in convs]})


@ai_bp.route("/chat", methods=["POST"])
@auth_required(permission="use_ai_assistant")
def chat_with_stella():
    user = get_current_user()
    business = db.session.get(Business, user.business_id)
    data = request.get_json(silent=True) or {}
    message_text = (data.get("message") or "").strip()
    if not message_text:
        return jsonify({"error": "Message cannot be empty"}), 400

    include_sample = bool(data.get("include_sample", True))
    conv_id = data.get("conversation_id")
    conv = None
    if conv_id:
        conv = AIConversation.query.filter_by(id=int(conv_id), user_id=user.id).first()
    if not conv:
        conv = AIConversation(
            business_id=user.business_id,
            user_id=user.id,
            title=message_text[:60] + ("..." if len(message_text) > 60 else ""),
        )
        db.session.add(conv)
        db.session.flush()

    user_msg = AIMessage(conversation_id=conv.id, sender="user", content=message_text)
    db.session.add(user_msg)

    result = handle_stella_message(business, user, message_text, include_sample=include_sample)
    pending_action = result.get("pending_action")

    asst_msg = AIMessage(
        conversation_id=conv.id,
        sender="assistant",
        content=result["reply"],
        tools_used=result.get("tools_used", []),
        data_snapshot=result.get("data_snapshot", {}),
        pending_action_id=pending_action.id if pending_action else None,
    )
    db.session.add(asst_msg)
    conv.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.session.commit()

    return jsonify({
        "conversation_id": conv.id,
        "user_message": user_msg.to_dict(),
        "assistant_message": asst_msg.to_dict(),
        "engine": result.get("engine"),
    })


@ai_bp.route("/actions/<int:action_id>/confirm", methods=["POST"])
@auth_required(permission="ai_execute_actions")
def confirm_action(action_id: int):
    user = get_current_user()
    action = AIPendingAction.query.filter_by(id=action_id, business_id=user.business_id).first()
    if not action:
        return jsonify({"error": "Pending action not found"}), 404

    ok, msg = execute_confirmed_action(action, user)
    if not ok:
        return jsonify({"error": msg, "action": action.to_dict()}), 400
    return jsonify({"message": msg, "action": action.to_dict()})


@ai_bp.route("/actions/<int:action_id>/cancel", methods=["POST"])
@auth_required(permission="use_ai_assistant")
def cancel_action(action_id: int):
    user = get_current_user()
    action = AIPendingAction.query.filter_by(id=action_id, business_id=user.business_id).first()
    if not action:
        return jsonify({"error": "Pending action not found"}), 404
    if action.status != "pending":
        return jsonify({"error": f"Action already {action.status}"}), 400
    action.status = "cancelled"
    action.resolved_at = datetime.now(timezone.utc).replace(tzinfo=None)
    action.result_summary = "Cancelled by user."
    db.session.commit()
    return jsonify({"message": "Action cancelled", "action": action.to_dict()})
