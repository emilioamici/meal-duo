import { useState } from 'react'
import { ContentCopy, DataObject, Download, Upload, UploadFile } from './icons'
import { Accordion } from './ui'
import { ImportSheet } from './ImportSheet'
import { useStore } from '../state/store'
import { useUi } from '../state/ui'
import { useActiveMember } from '../state/hooks'
import { exportPlan, planTemplate } from '../services/planIO'
import { copyText, downloadJson } from '../lib/files'
import { t } from '../i18n'

/** Importa / esporta il piano settimanale del membro selezionato in JSON (con tracciato vuoto e di esempio). */
export function PlanJsonCard({ bare = false }: { bare?: boolean }) {
  const { db } = useStore()
  const { showToast, weekStart } = useUi()
  const member = useActiveMember()
  const [importOpen, setImportOpen] = useState(false)
  const fileName = `meal-duo-${member.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`
  const body = (
    <>
      <p className="text-body-medium text-on-surface-variant">{t('Esporta il piano di {name} o un tracciato da compilare altrove (anche con un assistente AI), poi reimportalo: i nomi vengono associati al catalogo della famiglia.', { name: member.name })}</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button className="btn btn-filled state" onClick={() => setImportOpen(true)}><Upload size={20} />{t('Importa piano')}</button>
        <button className="btn btn-tonal state" onClick={() => { downloadJson(fileName, exportPlan(db, member.id, weekStart)); showToast(t('Piano esportato')) }}><Download size={20} />{t('Esporta piano')}</button>
        <button className="btn btn-tonal state" onClick={() => downloadJson('meal-duo-esempio.json', planTemplate('example'))}><UploadFile size={20} />{t('Tracciato di esempio')}</button>
        <button className="btn btn-tonal state" onClick={() => downloadJson('meal-duo-tracciato-vuoto.json', planTemplate('empty'))}><UploadFile size={20} />{t('Tracciato vuoto')}</button>
      </div>
      <button className="btn btn-text state mt-3" onClick={async () => showToast((await copyText(JSON.stringify(exportPlan(db, member.id, weekStart), null, 2))) ? t('JSON copiato negli appunti') : t('Copia non riuscita'))}><ContentCopy size={20} />{t('Copia il JSON negli appunti')}</button>
      <ImportSheet open={importOpen} onClose={() => setImportOpen(false)} initialMemberId={member.id} />
    </>
  )
  if (bare) return <div>{body}</div>
  return (
    <div className="mt-3">
      <Accordion id="week-json" title={t('Piano in JSON')} icon={<DataObject />} summary={t('Importa ed esporta il piano settimanale')} defaultOpen>
        {body}
      </Accordion>
    </div>
  )
}
