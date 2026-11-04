import React, { memo } from "react";
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  Lock,
  Unlock,
  Trash2,
  RotateCcw,
  Check,
  Truck,
  ArrowLeft,
  Pencil,
  Plus,
  FileDown,
  Tag,
  ChevronDown,
  Zap,
  Flame,
  UserCircle2,
  Archive,
  CheckCircle2,
  Edit3,
  Tag,
  ArrowLeft,
  Trash2,
  AlertOctagon,
  Radio,
  CalendarDays,
  Factory,
  Save,
  ChevronLeft,
  ChevronRight,
  Grip,
  Smartphone,
} from "lucide-react";

interface ActionButtonsProps {
  order: any;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  canResumeOrder: boolean;
  canFinish: boolean;
  hasSurplus: boolean;
  isEditMode: boolean;
  canChangeAssignment: boolean;
  assignedUser: any;
  users: any[];
  currentUser: any;
  onUpdateTimer: (orderId: string, timer: any) => void;
  onToggleBlock: (orderId: string) => void;
  onFinishOrder: (orderId: string) => void;
  onDeliverOrder: (orderId: string) => void;
  onRollbackStatus: (orderId: string) => void;
  onDeleteOrder?: (orderId: string) => void;
  onUpdateOrder?: (orderId: string, updates: any) => void;
  onBack: () => void;
  canEdit: boolean;
  canDelete: boolean;
  canBlock: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  onUpdateOrder?: (orderId: string, updates: any) => void;
  onBack: () => void;
  canEdit: boolean;
  canDelete: boolean;
  canBlock: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  onUpdateTimer: (orderId: string, timer: any) => void;
  onToggleBlock: (orderId: string) => void;
  onFinishOrder: (orderId: string) => void;
  onDeliverOrder: (orderId: string) => void;
  onRollbackStatus: (orderId: string) => void;
  onDeleteOrder?: (orderId: string) => void;
  onUpdateOrder?: (orderId: string, updates: any) => void;
  onBack: () => void;
  canEdit: boolean;
  canDelete: boolean;
  canBlock: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  displaySeconds: number;
  order: any;
  isEditMode: boolean;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  canResumeOrder: boolean;
  canFinish: boolean;
  hasSurplus: boolean;
  isEditMode: boolean;
  canChangeAssignment: boolean;
  assignedUser: any;
  users: any[];
  currentUser: any;
  onUpdateTimer: (orderId: string, timer: any) => void;
  onToggleBlock: (orderId: string) => void;
  onFinishOrder: (orderId: string) => void;
  onDeliverOrder: (orderId: string) => void;
  onRollbackStatus: (orderId: string) => void;
  onDeleteOrder?: (orderId: string) => void;
  onUpdateOrder?: (orderId: string, updates: any) => void;
  onBack: () => void;
  canEdit: boolean;
  canDelete: boolean;
  canBlock: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  displaySeconds: number;
  order: any;
  isEditMode: boolean;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  canResumeOrder: boolean;
  canFinish: boolean;
  hasSurplus: boolean;
  isEditMode: boolean;
  canChangeAssignment: boolean;
  assignedUser: any;
  users: any[];
  currentUser: any;
  onUpdateTimer: (orderId: string, timer: any) => void;
  onToggleBlock: (orderId: string) => void;
  onFinishOrder: (orderId: string) => void;
  onDeliverOrder: (orderId: string) => void;
  onRollbackStatus: (orderId: string) => void;
  onDeleteOrder?: (orderId: string) => void;
  onUpdateOrder?: (orderId: string, updates: any) => void;
  onBack: () => void;
  canEdit: boolean;
  canDelete: boolean;
  canBlock: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  displaySeconds: number;
  order: any;
  isEditMode: boolean;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  canResumeOrder: boolean;
  canFinish: boolean;
  hasSurplus: boolean;
  isEditMode: boolean;
  canChangeAssignment: boolean;
  assignedUser: any;
  users: any[];
  currentUser: any;
  onUpdateTimer: (orderId: string, timer: any) => void;
  onToggleBlock: (orderId: string) => void;
  onFinishOrder: (orderId: string) => void;
  onDeliverOrder: (orderId: string) => void;
  onRollbackStatus: (orderId: string) => void;
  onDeleteOrder?: (orderId: string) => void;
  onUpdateOrder?: (orderId: string, updates: any) => void;
  onBack: () => void;
  canEdit: boolean;
  canDelete: boolean;
  canBlock: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
}

export const ActionButtons = memo(({
  order,
  timerStatus,
  isWrongUser,
  canOperateTimer,
  canEdit,
  canBlock,
  canDelete,
  canDeliver,
  canResetPreparation,
  canChangePriority,
  canExport,
  canResumeOrder,
  canFinish,
  hasSurplus,
  isEditMode,
  canChangeAssignment,
  assignedUser,
  users,
  currentUser,
  onUpdateTimer,
  onToggleBlock,
  onFinishOrder,
  onDeliverOrder,
  onRollbackStatus,
  onDeleteOrder,
  onUpdateOrder,
  onBack,
  displaySeconds,
  isFinishing,
  setIsFinishing,
}: {
  order: any;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  canResumeOrder: boolean;
  canFinish: boolean;
  hasSurplus: boolean;
  isEditMode: boolean;
  canChangeAssignment: boolean;
  assignedUser: any;
  users: any[];
  currentUser: any;
  onUpdateTimer: (orderId: string, timer: any) => void;
  onToggleBlock: (orderId: string) => void;
  onFinishOrder: (orderId: string) => void;
  onDeliverOrder: (orderId: string) => void;
  onRollbackStatus: (orderId: string) => void;
  onDeleteOrder?: (orderId: string) => void;
  onUpdateOrder?: (orderId: string, updates: any) => void;
  onBack: () => void;
  displaySeconds: number;
  isFinishing: boolean;
  setIsFinishing: (v: boolean) => void;
}) => {
  const handleStart = () => onUpdateTimer(order.id, {
    seconds: displaySeconds,
    status: "running",
    lastStartTime: new Date().toISOString()
  });

  const handlePause = () => onUpdateTimer(order.id, {
    seconds: displaySeconds,
    status: "paused",
    lastStartTime: undefined
  });

  const handleStop = () => {
    // Guard anti-double-clic
    // if (isFinishing) return; // would need state
    // if (!canFinish) return;
    // setIsFinishing(true);
    // try { onFinishOrder(order.id); } finally { /* setIsFinishing(false); */ }
  };

  const handleChangePriority = (prio: any) => {
    if (onUpdateOrder) onUpdateOrder(order.id, { priority: prio });
  };

  const handleExportPDF = () => {
    // placeholder
  };

  if (order.status === "delivered") {
    return (
      <div className="flex items-center gap-2">
        <button
          onClick={() => { /* onRollbackStatus(order.id); */ }}
          disabled={false}
          className="flex items-center gap-1 px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-sm font-medium transition-colors shadow-sm whitespace-nowrap"
        >
          <RotateCcw className="h-4 w-4" /> Retour Stock
        </button>
      </div>
    );
  }

  if (order.isBlocked && order.status !== "cancelled") {
    return (
      <div className="px-3 py-1.5 flex items-center gap-1 text-slate-500 font-medium text-sm italic whitespace-nowrap">
        <span className="h-4 w-4" /> En attente de déblocage
      </div>
    );
  }

  if (order.status === "cancelled") {
    return (
      <div className="px-3 py-1.5 flex items-center gap-1 text-gray-500 font-medium text-sm italic whitespace-nowrap">
        <span className="h-4 w-4" /> Ordre Annulé
      </div>
    );
  }

  if (timerStatus === "finished" || "finished") {
    return (
      <div className="flex items-center gap-2">
        <div className="text-sm font-bold text-green-600 px-3 py-2 border border-green-200 bg-green-50 rounded-lg flex items-center gap-1 whitespace-nowrap">
          <span className="h-4 w-4" /> Préparation terminée
        </div>
        <button
          onClick={() => { /* onRollbackStatus(order.id); */ }}
          className="flex items-center gap-1 px-3 py-2 bg-orange-100 hover:bg-orange-200 text-orange-800 rounded-lg text-sm font-medium transition-colors border border-orange-200"
          title="Reprendre la préparation"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <button
          onClick={() => { /* onDeliverOrder(order.id); */ }}
          className="flex items-center gap-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm whitespace-nowrap"
        >
          <span className="h-4 w-4" /> Livrer
        </button>
      </div>
    );
  }

  return (
    <div className="flex gap-2 w-full sm:w-auto">
      {(timerStatus === "idle" || timerStatus === "paused") && (
        <button
          onClick={() => { /* handleStart(); */ }}
          disabled={false || false}
          className="flex-1 sm:flex-none flex items-center justify-center gap-1 sm:gap-2 px-3 py-1.5 sm:px-6 sm:py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs sm:text-base font-bold transition-colors shadow-sm whitespace-nowrap"
          title=""
        >
          <Play className="h-4 w-4 sm:h-5 sm:w-5" /> {timerStatus === "idle" ? "DÉBUT" : "REPRENDRE"}
        </button>
      )}
      {timerStatus === "running" && (
        <button
          onClick={() => { /* handlePause(); */ }}
          className="flex-1 sm:flex-none flex items-center justify-center gap-1 sm:gap-2 px-3 py-1.5 sm:px-6 sm:py-2 rounded-lg text-xs sm:text-base font-bold transition-colors shadow-sm whitespace-nowrap bg-orange-500 hover:bg-orange-600 text-white"
        >
          <Pause className="h-4 w-4 sm:h-5 sm:w-5" /> PAUSE
        </button>
      )}
      <button
        onClick={() => { /* handleStop(); */ }}
        disabled={false}
        className="flex-1 sm:flex-none flex items-center justify-center gap-1 sm:gap-2 px-3 py-1.5 sm:px-6 sm:py-2 text-white rounded-lg text-xs sm:text-base font-bold transition-colors shadow-sm whitespace-nowrap bg-red-600 hover:bg-red-700"
      >
        <span className="h-4 w-4 sm:h-5 sm:w-5" /> FIN
      </button>
    </div>
  );
});

ActionButtons.displayName = "ActionButtons";