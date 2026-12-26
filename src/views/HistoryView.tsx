import { useState } from 'react'
import { TableView } from '../components/icons'
import { PageHeader, Sheet } from '../components/ui'
import { HeaderActions } from '../components/Chrome'
import { MemberPills } from '../components/MemberPills'
import { WeekNav } from '../components/PlanWeek'
import { HistoryPanel, ReportCard } from '../components/History'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { useActiveMember } from '../state/hooks'
import { t } from '../i18n'

export function HistoryView() {
  const { members } = useStore()
  const { setMemberId, weekStart } = useUi()
  const member = useActiveMember()
  const [reportOpen, setReportOpen] = useState(false)

  return (
    <>
      <PageHeader title={t('Storico')} right={
        <>
          <button type="button" className="icon-btn state" data-testid="open-report" aria-label={t('Report in Excel')} title={t('Report in Excel')} onClick={() => setReportOpen(true)}>
            <TableView />
          </button>
          <HeaderActions />
        </>
      } />
      <WeekNav />
      <MemberPills members={members} value={member.id} onChange={setMemberId} />
      <HistoryPanel memberId={member.id} weekStart={weekStart} />

      <Sheet open={reportOpen} onClose={() => setReportOpen(false)} title={t('Report in Excel')}>
        <ReportCard bare memberId={member.id} />
      </Sheet>
    </>
  )
}
