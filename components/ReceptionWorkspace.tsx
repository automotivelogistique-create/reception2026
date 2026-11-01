import React, { useState, useMemo } from 'react';
import { ReconciliationStatus, ScannedItem, SessionMetadata, AppMode, QualityRedListEntry } from '../types';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { DesktopReceptionView } from './DesktopReceptionView';
import { MobileReceptionView } from './MobileReceptionView';
import { RedListInlinePanel } from './RedListInlinePanel';

interface UiConfig {
  themeColor: string;
  bgColor: string;
  bgLight: string;
  borderColor: string;
  shadowColor: string;
  mainIcon: React.ComponentType<any>;
  headerTitle: string;
  moduleName: string;
  createBtnText: string;
  thirdPartyIcon: React.ComponentType<any>;
  paletteLabel: string;
  tabReceipt: string;
  validateBtn: string;
}

export interface ReceptionWorkspaceProps {
  reconciliationData: ReconciliationStatus[];
  invoiceItems: import('../types').InvoiceItem[];
  scannedItems: ScannedItem[];
  sessionMeta: SessionMetadata;
  recentActivity: ScannedItem[];
  appMode: AppMode;
  uiConfig: UiConfig;
  isValidated: boolean;
  canEdit: boolean;
  user: string;
  hasRight: (id: string) => boolean;
  onScan: (code: string, qty?: number, orderNum?: string) => void;
  onEditItem: (item: ReconciliationStatus) => void;
  onSaveExpected?: (code: string, orderNumber: string | undefined, newExpected: number) => void;
  onSaveScannedDirect?: (code: string, orderNumber: string | undefined, newScanned: number, currentScanned: number) => void;
  onValidate: () => void;
  onExport: () => void;
  onOpenReliquatReport: () => void;
  onExitSession: () => void;
  onLogout: () => void;
  onQcDecision?: (scanId: string, qcStatus: 'approved' | 'rejected', details?: { nonConformityType?: string; decisionType?: string; rejectedQuantity?: number }) => void;
  onRedListChanged?: () => void;
  redList?: string[];
  redListEntries?: QualityRedListEntry[];
  onReceptionFromQc?: (code: string, orderNumber: string | undefined, quantity: number, qcData?: { status: 'approved' | 'rejected'; conformingQuantity: number; nonConformingQuantity: number; procedure: { checks: any[]; startedAt: string; remarks: string } }) => void;
  onCloseRedList?: (entryId: string) => void;
}

export const ReceptionWorkspace: React.FC<ReceptionWorkspaceProps> = (props) => {
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [filterEcartOnly, setFilterEcartOnly] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showRedListPanel, setShowRedListPanel] = useState(false);

  const handleRedListChanged = () => {
    props.onRedListChanged?.();
  };

  const filteredData = useMemo(
    () => filterEcartOnly
      ? props.reconciliationData.filter(r => r.status !== 'MATCH')
      : props.reconciliationData,
    [props.reconciliationData, filterEcartOnly]
  );

  const anomalyLines = useMemo(
    () => props.reconciliationData.filter(r => r.status !== 'MATCH'),
    [props.reconciliationData]
  );

  if (!isDesktop) {
    return (
      <MobileReceptionView
        {...props}
        filteredData={filteredData}
        filterEcartOnly={filterEcartOnly}
        onToggleFilter={setFilterEcartOnly}
        showHistory={showHistory}
        onToggleHistory={setShowHistory}
        onToggleRedListPanel={() => setShowRedListPanel(!showRedListPanel)}
      />
    );
  }

  return (
    <>
      {showRedListPanel && (
        <RedListInlinePanel
          invoiceItems={props.invoiceItems}
          onChanged={handleRedListChanged}
          onClose={() => setShowRedListPanel(false)}
        />
      )}
      <DesktopReceptionView
        {...props}
        filteredData={filteredData}
        anomalyCount={anomalyLines.length}
        filterEcartOnly={filterEcartOnly}
        onToggleFilter={setFilterEcartOnly}
      />
    </>
  );
};

export default ReceptionWorkspace;