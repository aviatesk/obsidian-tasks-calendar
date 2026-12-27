import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';

interface ActionConfirmationProps {
  message: string;
  actionLabel: string;
  runningLabel: string;
  isDestructive?: boolean;
  onConfirm: () => Promise<void>; // Has to remove the confirmation at its end
  onCancel: () => void;
}

export const ActionConfirmation: React.FC<ActionConfirmationProps> = ({
  message,
  actionLabel,
  runningLabel,
  isDestructive = false,
  onConfirm,
  onCancel,
}) => {
  const [isRunning, setIsRunning] = useState<boolean>(false);

  const handleConfirm = () => {
    setIsRunning(true);
    void onConfirm();
  };

  return (
    <div className="task-click-tooltip-confirm">
      <div
        className={`task-click-tooltip-confirm-message${isDestructive ? ' mod-warning' : ''}`}
      >
        <AlertCircle size={18} className="task-click-tooltip-confirm-icon" />
        <span>{message}</span>
      </div>
      <div className="task-click-tooltip-confirm-actions">
        <button
          className="task-click-tooltip-cancel-button"
          onClick={onCancel}
          disabled={isRunning}
        >
          Cancel
        </button>
        <button
          className={
            isDestructive
              ? 'task-click-tooltip-delete-button'
              : 'task-click-tooltip-save-button'
          }
          onClick={handleConfirm}
          disabled={isRunning}
        >
          {isRunning ? runningLabel : actionLabel}
        </button>
      </div>
    </div>
  );
};
