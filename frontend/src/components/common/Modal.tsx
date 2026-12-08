import React from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: "md" | "lg" | "xl";
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  size = "md",
  children,
}) => {
  if (!open) return null;
  const maxW = size === "xl" ? "max-w-3xl" : size === "lg" ? "max-w-2xl" : "max-w-lg";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-espresso-950/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className={`w-full ${maxW} rounded-2xl bg-white border border-cream-300 shadow-2xl overflow-hidden my-auto`}>
        <div className="flex items-start justify-between border-b border-cream-200 bg-cream-50 px-6 py-4">
          <div>
            <h3 className="font-display text-lg font-bold text-espresso-900">{title}</h3>
            {subtitle && <p className="text-xs text-espresso-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-espresso-500 hover:bg-cream-200 hover:text-espresso-900 transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-6 max-h-[78vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};
