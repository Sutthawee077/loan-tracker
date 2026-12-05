import { useState, useEffect, useCallback } from 'react';
import {
  Landmark,
  MessageSquare,
  ScanFace,
  LogOut,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  api,
  IS_STATIC_DEMO,
  getStoredToken,
  setStoredToken,
  clearStoredToken,
  setUnauthorizedHandler,
} from './services/api';
import { formatCurrency, formatThaiDate } from './utils/format';
import PinGate from './components/PinGate';
import SummaryCards from './components/SummaryCards';
import SearchFilterBar from './components/SearchFilterBar';
import LoanTable from './components/LoanTable';
import LoanModal from './components/LoanModal';
import LoanDetailDrawer from './components/LoanDetailDrawer';
import ConfirmDialog from './components/ConfirmDialog';
import SettleLoanModal from './components/SettleLoanModal';
import LinePreviewDrawer from './components/LinePreviewDrawer';
import PasskeyModal from './components/PasskeyModal';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [lineConfigured, setLineConfigured] = useState(false);
  const [hasPasskey, setHasPasskey] = useState(false);
  const [passkeyModalOpen, setPasskeyModalOpen] = useState(false);
  const [pinMessage, setPinMessage] = useState('');

  const [todayBangkok, setTodayBangkok] = useState('');
  const [summary, setSummary] = useState({
    total_active_principal: 0,
    total_pending_receivable: 0,
    total_pending_interest: 0,
    total_collected_active: 0,
    active_count: 0,
    due_today_count: 0,
    due_today_amount: 0,
    overdue_count: 0,
    overdue_amount: 0,
  });
  const [counts, setCounts] = useState({
    ALL: 0,
    PENDING: 0,
    DUE_TODAY: 0,
    OVERDUE: 0,
    PAID: 0,
  });
  const [loans, setLoans] = useState([]);
  const [loadingLoans, setLoadingLoans] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState(null);
  const [savingLoan, setSavingLoan] = useState(false);

  const [detailLoan, setDetailLoan] = useState(null);
  const [togglingInstallmentNo, setTogglingInstallmentNo] = useState(null);

  const [confirmState, setConfirmState] = useState({
    open: false,
    type: null,
    loan: null,
    loading: false,
  });
  const [settleState, setSettleState] = useState({
    open: false,
    loan: null,
    loading: false,
  });

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lineLogs, setLineLogs] = useState([]);
  const [triggeringReminder, setTriggeringReminder] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, tone = 'success') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchLoans = useCallback(
    async (nextSearch = search, nextStatus = statusFilter) => {
      setLoadingLoans(true);
      try {
        const data = await api.getLoans({ search: nextSearch, status: nextStatus });
        setLoans(data.loans || []);
        setSummary(data.summary);
        setCounts(data.counts);
        setTodayBangkok(data.today);
      } catch (err) {
        if (err.status !== 401) {
          showToast(err.message || 'ไม่สามารถโหลดข้อมูลได้', 'error');
        }
      } finally {
        setLoadingLoans(false);
      }
    },
    [search, statusFilter, showToast]
  );

  const fetchLineLogs = useCallback(async () => {
    if (!demoMode) return;
    try {
      const data = await api.getDemoLineLogs();
      setLineLogs(data.logs || []);
    } catch {
      // Ignore non-critical log fetch error
    }
  }, [demoMode]);

  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      setAuthenticated(false);
      setLoans([]);
      setPinMessage(msg || 'กรุณากรอกรหัส PIN เพื่อเข้าสู่ระบบอีกครั้ง');
    });

    async function bootstrap() {
      try {
        const cfg = await api.getAuthConfig();
        setDemoMode(Boolean(cfg.demoMode));
        setLineConfigured(Boolean(cfg.lineConfigured));
        setHasPasskey(Boolean(cfg.hasPasskey));

        if (getStoredToken()) {
          const session = await api.getSession();
          setDemoMode(Boolean(session.demoMode));
          setLineConfigured(Boolean(session.lineConfigured));
          setAuthenticated(true);
        }
      } catch {
        clearStoredToken();
        setAuthenticated(false);
      } finally {
        setBooting(false);
      }
    }

    bootstrap();
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    const timer = setTimeout(() => {
      fetchLoans(search, statusFilter);
    }, 120);
    return () => clearTimeout(timer);
  }, [authenticated, search, statusFilter, fetchLoans]);

  useEffect(() => {
    if (authenticated && demoMode) {
      fetchLineLogs();
    }
  }, [authenticated, demoMode, fetchLineLogs]);

  function handleAuthenticated(result) {
    setStoredToken(result.token);
    setDemoMode(Boolean(result.demoMode));
    setLineConfigured(Boolean(result.lineConfigured));
    setPinMessage('');
    setAuthenticated(true);
  }

  function handleLogout() {
    clearStoredToken();
    setAuthenticated(false);
    setLoans([]);
    setDetailLoan(null);
    setDrawerOpen(false);
    setPasskeyModalOpen(false);
    setPinMessage('');
  }

  function handleOpenAddModal() {
    setEditingLoan(null);
    setModalOpen(true);
  }

  function handleOpenEditModal(loan) {
    setEditingLoan(loan);
    setModalOpen(true);
  }

  async function handleSaveLoan(payload) {
    setSavingLoan(true);
    try {
      if (editingLoan) {
        const updated = await api.updateLoan(editingLoan.id, payload);
        if (detailLoan && detailLoan.id === editingLoan.id) {
          setDetailLoan(updated.loan);
        }
        showToast(`บันทึกการแก้ไขข้อมูล ${payload.borrower_name} แล้ว`);
      } else {
        const created = await api.createLoan(payload);
        const lineMsg = created.lineNotification?.sent
          ? ' และส่งแจ้งเตือน LINE OA แล้ว'
          : created.lineNotification?.simulated
            ? ' พร้อมจำลอง Flex Message ใน LINE Preview'
            : '';
        showToast(`เพิ่มรายการ ${payload.borrower_name} เรียบร้อย${lineMsg}`);
        if (demoMode && created.lineNotification?.preview) {
          fetchLineLogs();
        }
      }
      setModalOpen(false);
      await fetchLoans(search, statusFilter);
    } finally {
      setSavingLoan(false);
    }
  }

  function handleAskMarkPaid(loan) {
    setSettleState({
      open: true,
      loan,
      loading: false,
    });
  }

  function handleAskDelete(loan) {
    setConfirmState({
      open: true,
      type: 'delete',
      loan,
      loading: false,
    });
  }

  async function handleConfirmSettle(paymentType) {
    const { loan } = settleState;
    if (!loan) return;

    setSettleState((prev) => ({ ...prev, loading: true }));
    try {
      const res = await api.markLoanPaid(loan.id, paymentType);
      if (detailLoan && detailLoan.id === loan.id) {
        setDetailLoan(res.loan);
      }
      if (res.loan?.status === 'PAID') {
        showToast(`ปิดยอดรายการ ${loan.borrower_name} (จ่ายทั้งคู่เรียบร้อย) แล้ว`);
      } else if (paymentType === 'PRINCIPAL') {
        showToast(
          `บันทึกจ่ายต้นหมดของ ${loan.borrower_name} แล้ว (คงค้างดอกเบี้ย ${formatCurrency(res.loan.remaining_interest)})`
        );
      } else if (paymentType === 'INTEREST') {
        showToast(
          `บันทึกจ่ายดอกเบี้ยหมดของ ${loan.borrower_name} แล้ว (คงค้างเงินต้น ${formatCurrency(res.loan.remaining_principal)})`
        );
      }
      setSettleState({ open: false, loan: null, loading: false });
      await fetchLoans(search, statusFilter);
    } catch (err) {
      showToast(err.message || 'ไม่สามารถบันทึกการปิดยอดได้', 'error');
      setSettleState((prev) => ({ ...prev, loading: false }));
    }
  }

  async function handleConfirmAction() {
    const { type, loan } = confirmState;
    if (!loan) return;

    setConfirmState((prev) => ({ ...prev, loading: true }));
    try {
      if (type === 'delete') {
        await api.deleteLoan(loan.id);
        if (detailLoan && detailLoan.id === loan.id) {
          setDetailLoan(null);
        }
        showToast(`ลบรายการ ${loan.borrower_name} เรียบร้อยแล้ว`);
      }
      setConfirmState({ open: false, type: null, loan: null, loading: false });
      await fetchLoans(search, statusFilter);
    } catch (err) {
      showToast(err.message || 'ไม่สามารถดำเนินการได้', 'error');
      setConfirmState((prev) => ({ ...prev, loading: false }));
    }
  }

  async function handleToggleInstallment(loanId, installmentNo) {
    setTogglingInstallmentNo(installmentNo);
    try {
      const result = await api.toggleInstallment(loanId, installmentNo);
      setDetailLoan(result.loan);
      if (result.toggled?.status === 'PAID') {
        if (result.loan.status === 'PAID') {
          showToast(`ชำระครบทุกงวดของ ${result.loan.borrower_name} และปิดยอดแล้ว`);
        } else {
          showToast(
            `รับชำระงวดที่ ${installmentNo}/${result.loan.installment_count} ของ ${result.loan.borrower_name} แล้ว`
          );
        }
      } else {
        showToast(
          `ยกเลิกสถานะชำระงวดที่ ${installmentNo}/${result.loan.installment_count} แล้ว`
        );
      }
      await fetchLoans(search, statusFilter);
    } catch (err) {
      showToast(err.message || 'ไม่สามารถอัปเดตสถานะงวดได้', 'error');
    } finally {
      setTogglingInstallmentNo(null);
    }
  }

  async function handleTriggerDemoReminder(round = 'morning') {
    setTriggeringReminder(true);
    try {
      const result = await api.triggerDemoDailyReminder(round);
      await fetchLineLogs();
      const roundLabel = round === 'evening' ? 'รอบเย็น 18:00 น.' : 'รอบเช้า 08:00 น.';
      if (result.skipped) {
        showToast('ไม่มีรายการเกินกำหนด ครบกำหนดวันนี้ หรือครบกำหนดพรุ่งนี้');
      } else {
        showToast(
          `สร้างข้อความสรุป${roundLabel}แล้ว (เกินกำหนด ${result.overdueCount} | วันนี้ ${result.dueTodayCount} | พรุ่งนี้ ${result.dueTomorrowCount ?? 0})`
        );
      }
    } catch (err) {
      showToast(err.message || 'ไม่สามารถจำลองแจ้งเตือนได้', 'error');
    } finally {
      setTriggeringReminder(false);
    }
  }

  async function handleResetDemoData() {
    setResettingDemo(true);
    try {
      await api.resetDemoData();
      setDetailLoan(null);
      setSearch('');
      setStatusFilter('ALL');
      await fetchLoans('', 'ALL');
      await fetchLineLogs();
      showToast('รีเซ็ตข้อมูลทดลองกลับสู่ค่าเริ่มต้นแล้ว');
    } catch (err) {
      showToast(err.message || 'ไม่สามารถรีเซ็ตข้อมูลได้', 'error');
    } finally {
      setResettingDemo(false);
    }
  }

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F7F6F3] flex items-center justify-center text-sm text-[#57534E]">
        กำลังเตรียมระบบ...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <PinGate
        demoMode={demoMode}
        staticDemo={IS_STATIC_DEMO}
        hasPasskey={hasPasskey}
        initialMessage={pinMessage}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F6F3] text-[#1C1917]">
      {/* Top Header */}
      <header className="bg-white border-b border-[#E7E5E0] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#0F766E] text-white flex items-center justify-center shrink-0">
              <Landmark className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-[#1C1917] truncate">
                สมุดคุมเงินกู้
              </h1>
              <p className="text-xs text-[#78716C] truncate">
                {todayBangkok ? `วันนี้ ${formatThaiDate(todayBangkok)}` : 'Asia/Bangkok'} (UTC+7)
                {IS_STATIC_DEMO
                  ? ' • โหมดทดลอง (เบราว์เซอร์)'
                  : demoMode
                    ? ' • โหมดทดลอง'
                    : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {demoMode && (
              <button
                type="button"
                onClick={() => {
                  fetchLineLogs();
                  setDrawerOpen(true);
                }}
                className="h-9 px-3 rounded-lg border border-[#E7E5E0] bg-[#FAFAF9] hover:bg-[#F2F0EB] text-xs font-medium text-[#1C1917] inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <MessageSquare className="w-4 h-4 text-[#57534E]" strokeWidth={1.5} />
                <span className="hidden sm:inline">ดูตัวอย่าง LINE OA</span>
                <span className="sm:hidden">LINE</span>
                {lineLogs.length > 0 && (
                  <span className="font-figure text-xs text-[#78716C]">
                    {lineLogs.length}
                  </span>
                )}
              </button>
            )}

            {!IS_STATIC_DEMO && (
              <button
                type="button"
                onClick={() => setPasskeyModalOpen(true)}
                className="h-9 px-3 rounded-lg border border-[#E7E5E0] bg-white hover:bg-[#FAFAF9] text-xs font-medium text-[#57534E] hover:text-[#1C1917] inline-flex items-center gap-2 transition-colors cursor-pointer"
                title="ตั้งค่าสแกนหน้า / ลายนิ้วมือ"
              >
                <ScanFace className="w-4 h-4 text-[#57534E]" strokeWidth={1.5} />
                <span className="hidden sm:inline">สแกนหน้า</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="h-9 px-3 rounded-lg border border-[#E7E5E0] bg-white hover:bg-[#FAFAF9] text-xs font-medium text-[#57534E] hover:text-[#1C1917] inline-flex items-center gap-2 transition-colors cursor-pointer"
              title="ล็อกหน้าจอ"
            >
              <LogOut className="w-4 h-4 text-[#57534E]" strokeWidth={1.5} />
              <span className="hidden sm:inline">ล็อกหน้าจอ</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Single-Page Workspace */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <SummaryCards
          summary={summary}
          activeStatus={statusFilter}
          onSelectStatus={setStatusFilter}
        />

        <section
          aria-label="ตารางจัดการรายการเงินกู้"
          className="bg-white border border-[#E7E5E0] rounded-xl overflow-hidden"
        >
          <SearchFilterBar
            search={search}
            onSearchChange={setSearch}
            statusFilter={statusFilter}
            onStatusChange={setStatusFilter}
            counts={counts}
            onAddClick={handleOpenAddModal}
          />

          <LoanTable
            loans={loans}
            loading={loadingLoans}
            onEdit={handleOpenEditModal}
            onDelete={handleAskDelete}
            onMarkPaid={handleAskMarkPaid}
            onOpenDetail={(loan) => setDetailLoan(loan)}
            hasActiveFilters={Boolean(search.trim() || statusFilter !== 'ALL')}
            onResetFilters={() => {
              setSearch('');
              setStatusFilter('ALL');
            }}
          />
        </section>
      </main>

      <LoanModal
        open={modalOpen}
        editingLoan={editingLoan}
        saving={savingLoan}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveLoan}
      />

      <LoanDetailDrawer
        open={Boolean(detailLoan)}
        loan={detailLoan}
        togglingNo={togglingInstallmentNo}
        disableEscape={modalOpen || confirmState.open || settleState.open}
        onClose={() => setDetailLoan(null)}
        onToggleInstallment={handleToggleInstallment}
        onEdit={handleOpenEditModal}
        onMarkPaid={handleAskMarkPaid}
        onDelete={handleAskDelete}
      />

      <SettleLoanModal
        open={settleState.open}
        loan={settleState.loan}
        loading={settleState.loading}
        onConfirm={handleConfirmSettle}
        onCancel={() => setSettleState({ open: false, loan: null, loading: false })}
      />

      <ConfirmDialog
        open={confirmState.open}
        title="ยืนยันการลบรายการเงินกู้"
        message={`ต้องการลบข้อมูลของ "${confirmState.loan?.borrower_name}" ออกจากระบบถาวรหรือไม่`}
        confirmLabel="ยืนยันการลบ"
        tone="danger"
        loading={confirmState.loading}
        onConfirm={handleConfirmAction}
        onCancel={() =>
          setConfirmState({ open: false, type: null, loan: null, loading: false })
        }
      />

      <LinePreviewDrawer
        open={drawerOpen}
        demoMode={demoMode}
        lineConfigured={lineConfigured}
        logs={lineLogs}
        triggering={triggeringReminder}
        resetting={resettingDemo}
        onClose={() => setDrawerOpen(false)}
        onTriggerReminder={handleTriggerDemoReminder}
        onResetDemoData={handleResetDemoData}
      />

      <PasskeyModal
        open={passkeyModalOpen}
        onClose={() => setPasskeyModalOpen(false)}
        onPasskeysChanged={setHasPasskey}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm animate-enter">
          <div
            className={`px-4 py-3 rounded-xl border shadow-md flex items-center gap-2 text-xs font-medium ${
              toast.tone === 'error'
                ? 'bg-red-50 border-red-200 text-[#B91C1C]'
                : 'bg-[#1C1917] border-[#1C1917] text-white'
            }`}
          >
            {toast.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#2DD4BF] shrink-0" strokeWidth={1.5} />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}
