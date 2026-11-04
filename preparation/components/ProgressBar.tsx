import React, { memo } from "react";

interface ProgressBarProps {
  progress: number;
  orderStatus: string;
  isBlocked: boolean;
}

export const ProgressBar = memo(({ progress, orderStatus, isBlocked }: {
  progress: number;
  orderStatus: string;
  isBlocked: boolean;
}) => (
  <div className="flex items-center gap-2 sm:gap-3">
    <div className="flex-1 h-1.5 sm:h-2.5 bg-gray-100 rounded-full overflow-hidden">
      <div
        className={`h-full transition-all duration-500 ease-out ${
          orderStatus === "cancelled"
            ? "bg-slate-400"
            : progress === 100
            ? "bg-green-500"
            : "bg-blue-600"
        }`}
        style={{ width: `${progress}%` }}
      />
    </div>
    <span className="text-[10px] sm:text-xs font-bold text-gray-600 min-w-[2rem] sm:min-w-[2.5rem] text-right">
      {progress}%
    </span>
  </div>
));

ProgressBar.displayName = "ProgressBar";