from datetime import datetime, timezone
from app.extensions import db


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class AIConversation(db.Model):
    __tablename__ = "ai_conversations"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    title = db.Column(db.String(160), default="Business Consultation")
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    updated_at = db.Column(db.DateTime, default=utcnow, onupdate=utcnow, nullable=False)

    messages = db.relationship("AIMessage", backref="conversation", lazy=True, cascade="all, delete-orphan", order_by="AIMessage.created_at.asc()")

    def to_dict(self, include_messages: bool = False):
        data = {
            "id": self.id,
            "title": self.title,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_messages:
            data["messages"] = [m.to_dict() for m in self.messages]
        return data


class AIMessage(db.Model):
    __tablename__ = "ai_messages"

    id = db.Column(db.Integer, primary_key=True)
    conversation_id = db.Column(db.Integer, db.ForeignKey("ai_conversations.id"), nullable=False, index=True)
    sender = db.Column(db.String(20), nullable=False)  # user | assistant
    content = db.Column(db.Text, nullable=False)
    tools_used = db.Column(db.JSON, default=list)
    data_snapshot = db.Column(db.JSON, default=dict)
    pending_action_id = db.Column(db.Integer, db.ForeignKey("ai_pending_actions.id"), nullable=True)
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)

    pending_action = db.relationship("AIPendingAction")

    def to_dict(self):
        return {
            "id": self.id,
            "sender": self.sender,
            "content": self.content,
            "tools_used": self.tools_used or [],
            "data_snapshot": self.data_snapshot or {},
            "pending_action": self.pending_action.to_dict() if self.pending_action else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class AIPendingAction(db.Model):
    """Stores confirmation-gated actions proposed by Stella before writing to the database."""
    __tablename__ = "ai_pending_actions"

    id = db.Column(db.Integer, primary_key=True)
    business_id = db.Column(db.Integer, db.ForeignKey("businesses.id"), nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    action_type = db.Column(db.String(60), nullable=False)  # record_expense | create_order | restock_ingredient
    summary = db.Column(db.String(300), nullable=False)
    payload_json = db.Column(db.JSON, nullable=False, default=dict)
    status = db.Column(db.String(20), nullable=False, default="pending")  # pending | confirmed | cancelled | failed
    result_summary = db.Column(db.String(300), default="")
    created_at = db.Column(db.DateTime, default=utcnow, nullable=False)
    resolved_at = db.Column(db.DateTime, nullable=True)

    def to_dict(self):
        return {
            "id": self.id,
            "action_type": self.action_type,
            "summary": self.summary,
            "payload": self.payload_json or {},
            "status": self.status,
            "result_summary": self.result_summary,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "resolved_at": self.resolved_at.isoformat() if self.resolved_at else None,
        }
