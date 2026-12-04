'use client'
import { useState, useEffect } from 'react'
import { supabase, getParametres, getClientId } from '../../../lib/supabase'
import { useRouter } from 'next/navigation'
import { theme, Logo } from '../../../lib/theme.jsx'
import { useTheme } from '../../../lib/useTheme'
import { useIsMobile } from '../../../lib/useIsMobile'
import { log } from '../../../lib/useLog'
import { SAISONS, getYearsRange } from '../../../lib/saison'
import BackButton from '../../../components/BackButton'
import { Alert } from '../../../components/ui'
import CarteTotauxCouverts from '../../../components/CarteTotauxCouverts'
import { useTranslation } from 'react-i18next'

const genId = () => crypto.randomUUID()

export default function NouvelleCarte() {
  const { t } = useTranslation()
  const { nomEtablissement, logoUrl } = useTheme()
  const isMobile = useIsMobile()
  const [nom, setNom] = useState('')
  const [saison, setSaison] = useState('')
  const [annee, setAnnee] = useState(new Date().getFullYear())
  const [prixBase, setPrixBase] = useState('')
  const [nbCouverts, setNbCouverts] = useState('1')
  const [description, setDescription] = useState('')
  const [sections, setSections] = useState([{ _id: genId(), titre: '', items: [{ _id: genId(), ficheId: '', description: '', supplement: '', relation: 'et' }] }])
  const [fiches, setFiches] = useState([])
  const [params, setParams] = useState({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const c = theme.couleurs
  const annees = getYearsRange()

  useEffect(() => {
    checkUser()
    loadFiches()
    loadParams()
  }, [])

  const checkUser = async () => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) router.push('/')
  }

  const loadParams = async () => {
    const p = await getParametres()
    setParams(p)
  }

  const loadFiches = async () => {
    const clientId = await getClientId()
    if (!clientId) return
    const { data } = await supabase
      .from('fiches')
      .select('id, nom, categorie, cout_portion, prix_ttc, allergenes')
      .eq('client_id', clientId)
      .or('is_sub_fiche.is.null,is_sub_fiche.eq.false')
      .or('archive.is.null,archive.eq.false')
      .order('nom')
    setFiches(data || [])
  }

  // ── Sections / Items helpers ──

  const addSection = () => {
    setSections([...sections, { _id: genId(), titre: '', items: [{ _id: genId(), ficheId: '', description: '', supplement: '', relation: 'et' }] }])
  }

  const removeSection = (sIdx) => {
    if (sections.length <= 1) return
    setSections(sections.filter((_, i) => i !== sIdx))
  }

  const updateSection = (sIdx, field, value) => {
    const copy = [...sections]
    copy[sIdx] = { ...copy[sIdx], [field]: value }
    setSections(copy)
  }

  const addItem = (sIdx) => {
    const copy = [...sections]
    copy[sIdx].items = [...copy[sIdx].items, { _id: genId(), ficheId: '', description: '', supplement: '', relation: 'et' }]
    setSections(copy)
  }

  const removeItem = (sIdx, iIdx) => {
    const copy = [...sections]
    if (copy[sIdx].items.length <= 1) return
    copy[sIdx].items = copy[sIdx].items.filter((_, i) => i !== iIdx)
    setSections(copy)
  }

  const updateItem = (sIdx, iIdx, field, value) => {
    const copy = [...sections]
    copy[sIdx].items = [...copy[sIdx].items]
    copy[sIdx].items[iIdx] = { ...copy[sIdx].items[iIdx], [field]: value }
    setSections(copy)
  }

  // ── Calcul des coûts ──

  const getFiche = (ficheId) => fiches.find(f => f.id === ficheId)

  const calculerCouts = (baseOnly = false) => {
    let coutMatiere = 0, totalSuppPrix = 0
    for (const section of sections) {
      let groups = [], current = null
      for (const item of section.items) {
        if ((item.relation || 'et') === 'et') {
          if (current) groups.push(current)
          current = { et: item, ous: [] }
        } else if (current) {
          current.ous.push(item)
        }
      }
      if (current) groups.push(current)
      for (const g of groups) {
        const etCost = getFiche(g.et.ficheId)?.cout_portion || 0
        if (g.ous.length === 0) {
          coutMatiere += etCost
        } else {
          const ouAvecSup = g.ous.find(o => Number(o.supplement) > 0)
          if (ouAvecSup) {
            if (baseOnly) {
              // Vue base : client ne prend pas le suppl. → coût du plat "et"
              coutMatiere += etCost
            } else {
              // Vue complète : on retient le coût du plat ou + supplément
              coutMatiere += (getFiche(ouAvecSup.ficheId)?.cout_portion || 0)
              totalSuppPrix += Number(ouAvecSup.supplement)
            }
          } else {
            // ou sans supplément : moyenne des plats liés
            const costs = [etCost, ...g.ous.map(o => getFiche(o.ficheId)?.cout_portion || 0)]
            coutMatiere += costs.reduce((a, b) => a + b, 0) / costs.length
          }
        }
      }
    }
    return { coutMatiere, totalSuppPrix }
  }

  const { coutMatiere, totalSuppPrix: totalSupplements } = calculerCouts(false)
  const { coutMatiere: coutBase } = calculerCouts(true)

  const prix = parseFloat(prixBase) || 0
  const prixTotal = prix + totalSupplements

  const ratio = prixTotal > 0 && coutMatiere > 0
    ? (coutMatiere / (prixTotal / 1.10) * 100).toFixed(1)
    : null

  const ratioBase = prix > 0 && coutBase > 0
    ? (coutBase / (prix / 1.10) * 100).toFixed(1)
    : null

  // Prix et coûts sont par personne ; les totaux ne servent qu'à l'affichage.
  const couverts = Math.max(1, parseInt(nbCouverts, 10) || 1)

  const seuilVert = parseFloat(params['seuil_vert_cuisine'] || 28)
  const seuilOrange = parseFloat(params['seuil_orange_cuisine'] || 35)

  const prixIndicatif = coutMatiere > 0
    ? (coutMatiere / (seuilVert / 100) * (1 + parseFloat(params['tva_restauration'] || 10) / 100)).toFixed(2)
    : null

  const fcColor = (fc) => {
    if (!fc) return { bg: c.fond, color: c.texteMuted }
    const n = parseFloat(fc)
    if (n < seuilVert) return { bg: '#EAF3DE', color: '#3B6D11' }
    if (n < seuilOrange) return { bg: '#FAEEDA', color: '#854F0B' }
    return { bg: '#FCEBEB', color: '#A32D2D' }
  }

  // ── Submit ──

  const handleSubmit = async () => {
    if (!nom) { setError(t('cartes.form.nameRequired')); return }
    if (sections.some(s => !s.titre)) { setError(t('cartes.form.sectionTitleRequired')); return }
    setLoading(true)
    setError('')

    const clientId = await getClientId()
    if (!clientId) { setError(t('cartes.form.sessionExpired')); setLoading(false); return }

    const { data: carte, error: errCarte } = await supabase
      .from('cartes')
      .insert([{
        nom, saison: saison || null, annee: annee || null, description,
        prix_base: prixBase ? parseFloat(prixBase) : null,
        nb_couverts: couverts,
        client_id: clientId
      }])
      .select()
      .single()

    if (errCarte) { setError(t('cartes.form.errorGeneric', { message: errCarte.message })); setLoading(false); return }

    for (let sIdx = 0; sIdx < sections.length; sIdx++) {
      const s = sections[sIdx]
      const { data: sec, error: errSec } = await supabase
        .from('carte_sections')
        .insert([{ carte_id: carte.id, client_id: clientId, titre: s.titre, ordre: sIdx }])
        .select()
        .single()

      if (errSec) { setError(t('cartes.form.errorSection', { message: errSec.message })); setLoading(false); return }

      const itemsToInsert = s.items
        .filter(i => i.ficheId)
        .map((i, iIdx) => ({
          section_id: sec.id,
          carte_id: carte.id,
          client_id: clientId,
          fiche_id: i.ficheId,
          nom: getFiche(i.ficheId)?.nom || '',
          description: i.description || null,
          supplement: i.supplement ? parseFloat(i.supplement) : 0,
          relation: i.relation || 'et',
          ordre: iIdx
        }))

      if (itemsToInsert.length > 0) {
        const { error: errItems } = await supabase.from('carte_items').insert(itemsToInsert)
        if (errItems) { setError(t('cartes.form.errorItems', { message: errItems.message })); setLoading(false); return }
      }
    }

    await log({
      action: 'CREATION', entite: 'carte', entite_id: carte.id,
      entite_nom: nom, section: 'cuisine',
      details: `Saison: ${[saison, annee].filter(Boolean).join(' ')}, ${sections.length} sections`
    })

    router.push('/cartes')
  }

  // ── Render ──

  return (
    <div style={{ minHeight: '100vh', background: c.fond }}>

      {/* Header — responsive (wrap, pas de débordement iPhone) */}
      <div style={{
        background: c.principal,
        borderBottom: `0.5px solid ${c.accent}40`,
        padding: isMobile ? '10px 12px' : '0 24px',
        display: 'flex', flexWrap: 'wrap', alignItems: 'center',
        justifyContent: 'space-between', gap: '10px', rowGap: '10px',
        minHeight: isMobile ? 'auto' : '56px',
        position: 'sticky', top: 0, zIndex: 100,
        boxSizing: 'border-box', maxWidth: '100%',
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: isMobile ? 8 : 12,
          minWidth: 0, flex: '1 1 160px', maxWidth: '100%',
        }}>
          <div style={{ flexShrink: 0 }}>
            <Logo height={isMobile ? 26 : 30} couleur="white" nom={nomEtablissement} logoUrl={logoUrl} onClick={() => router.push('/fiches')} />
          </div>
          {!isMobile && <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: '13px' }}>|</span>}
          <BackButton fallback="/cartes" style={{ padding: isMobile ? '6px 10px' : '6px 12px', fontSize: isMobile ? '12px' : '13px', flexShrink: 0 }} />
          <span style={{
            fontSize: isMobile ? '14px' : '15px', fontWeight: '500', color: 'white',
            minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>{t('cartes.form.newTitle')}</span>
        </div>
        <button type="button" onClick={handleSubmit} disabled={loading} style={{
          background: loading ? c.texteMuted : c.accent,
          color: 'white', border: 'none', borderRadius: '8px',
          padding: isMobile ? '10px 16px' : '8px 20px', fontSize: '13px', fontWeight: '600',
          cursor: loading ? 'not-allowed' : 'pointer',
          flex: isMobile ? '1 1 100%' : '0 0 auto',
          width: isMobile ? '100%' : 'auto',
        }}>
          {loading ? t('cartes.form.saving') : t('cartes.form.saveCarte')}
        </button>
      </div>

      <div style={{ padding: isMobile ? '12px' : '24px', maxWidth: '900px', margin: '0 auto' }}>

        {error && (
          <Alert variant="error" style={{ marginBottom: '20px' }}>
            {error}
          </Alert>
        )}

        {/* Informations */}
        <div style={{ background: 'white', borderRadius: '12px', padding: '24px', border: `0.5px solid ${c.bordure}`, marginBottom: '16px' }}>
          <div className="sk-label-muted" style={{ fontSize: '13px', color: c.texteMuted, marginBottom: '16px' }}>
            {t('cartes.form.infoTitle')}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '16px' }}>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ fontSize: '12px', color: c.texteMuted, fontWeight: '500', display: 'block', marginBottom: '6px' }}>{t('cartes.form.nameLabel')}</label>
              <input type="text" value={nom} onChange={e => setNom(e.target.value)}
                placeholder={t('cartes.form.namePlaceholder')}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: `0.5px solid ${c.bordure}`, fontSize: '14px', outline: 'none', color: c.texte, boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '12px', color: c.texteMuted, fontWeight: '500', display: 'block', marginBottom: '6px' }}>{t('cartes.form.season')}</label>
                <select value={saison} onChange={e => setSaison(e.target.value)} style={{
                  width: '100%', padding: '10px 12px', borderRadius: '8px',
                  border: `0.5px solid ${c.bordure}`, fontSize: '14px',
                  background: 'white', outline: 'none', color: c.texte
                }}>
                  <option value="">{t('cartes.form.none')}</option>
                  {SAISONS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '12px', color: c.texteMuted, fontWeight: '500', display: 'block', marginBottom: '6px' }}>{t('cartes.form.year')}</label>
                <select value={annee || ''} onChange={e => setAnnee(e.target.value ? parseInt(e.target.value, 10) : null)} style={{
                  width: '100%', padding: '10px 12px', borderRadius: '8px',
                  border: `0.5px solid ${c.bordure}`, fontSize: '14px',
                  background: 'white', outline: 'none', color: c.texte
                }}>
                  <option value="">{t('cartes.form.none')}</option>
                  {annees.map(y => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label style={{ fontSize: '12px', color: c.texteMuted, fontWeight: '500', display: 'block', marginBottom: '6px' }}>{t('cartes.form.basePriceLabel')}</label>
              <input type="number" value={prixBase} onChange={e => setPrixBase(e.target.value)}
                placeholder={t('cartes.form.basePricePlaceholder')} step="0.01"
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: `0.5px solid ${c.bordure}`, fontSize: '14px', outline: 'none', color: c.texte, boxSizing: 'border-box' }}
              />
              {prixIndicatif && (
                <div style={{ fontSize: '11px', color: c.vert, marginTop: '4px' }}>
                  {t('cartes.form.indicativePrice', { seuil: seuilVert })} <strong>{prixIndicatif} &euro;</strong>
                </div>
              )}
            </div>
            <div>
              <label style={{ fontSize: '12px', color: c.texteMuted, fontWeight: '500', display: 'block', marginBottom: '6px' }}>{t('cartes.form.coversLabel')}</label>
              <input type="number" value={nbCouverts} onChange={e => setNbCouverts(e.target.value)}
                onBlur={() => setNbCouverts(String(couverts))} min="1" step="1"
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: `0.5px solid ${c.bordure}`, fontSize: '14px', outline: 'none', color: c.texte, boxSizing: 'border-box' }}
              />
              <div style={{ fontSize: '11px', color: c.texteMuted, marginTop: '4px' }}>{t('cartes.form.coversHint')}</div>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ fontSize: '12px', color: c.texteMuted, fontWeight: '500', display: 'block', marginBottom: '6px' }}>{t('cartes.form.description')}</label>
              <textarea value={description} onChange={e => setDescription(e.target.value)}
                placeholder={t('cartes.form.descriptionPlaceholder')} rows={2}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: `0.5px solid ${c.bordure}`, fontSize: '14px', outline: 'none', resize: 'vertical', fontFamily: 'inherit', color: c.texte, boxSizing: 'border-box' }}
              />
            </div>
          </div>
        </div>

        {/* Sections */}
        {sections.map((section, sIdx) => (
          <div key={section._id} style={{ background: 'white', borderRadius: '12px', padding: '20px', border: `0.5px solid ${c.bordure}`, marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <div style={{ flex: 1 }}>
                <input type="text" value={section.titre} onChange={e => updateSection(sIdx, 'titre', e.target.value)}
                  placeholder={t('cartes.form.sectionTitlePlaceholder')}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: `0.5px solid ${c.bordure}`, fontSize: '14px', fontWeight: '500', outline: 'none', color: c.texte, boxSizing: 'border-box' }}
                />
              </div>
              <span style={{ fontSize: '11px', color: c.texteMuted }}>{t('cartes.form.sectionN', { n: sIdx + 1 })}</span>
              {sections.length > 1 && (
                <button onClick={() => removeSection(sIdx)} style={{
                  background: 'transparent', border: 'none', color: '#A32D2D',
                  fontSize: '18px', cursor: 'pointer', padding: '4px 8px'
                }}>&times;</button>
              )}
            </div>

            {section.items.map((item, iIdx) => {
              const fiche = getFiche(item.ficheId)
              const isOu = item.relation === 'ou'
              const hasSup = Number(item.supplement) > 0
              return (
                <div key={item._id}>
                  {/* Sélecteur et/ou (sauf premier item) */}
                  {iIdx > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'center', margin: '4px 0' }}>
                      <div style={{ display: 'flex', borderRadius: '6px', overflow: 'hidden', border: `1px solid ${c.bordure}` }}>
                        <button onClick={() => updateItem(sIdx, iIdx, 'relation', 'et')} style={{
                          padding: '3px 12px', fontSize: '11px', fontWeight: '600', cursor: 'pointer', border: 'none',
                          background: !isOu ? c.accent : 'white', color: !isOu ? 'white' : c.texteMuted
                        }}>{t('cartes.form.relationAnd')}</button>
                        <button onClick={() => updateItem(sIdx, iIdx, 'relation', 'ou')} style={{
                          padding: '3px 12px', fontSize: '11px', fontWeight: '600', cursor: 'pointer', border: 'none',
                          background: isOu ? '#D97706' : 'white', color: isOu ? 'white' : c.texteMuted
                        }}>{t('cartes.form.relationOr')}</button>
                      </div>
                    </div>
                  )}
                  <div style={{
                    background: isOu ? '#FFF7ED' : c.fond, borderRadius: '8px', padding: '12px',
                    marginBottom: '4px', border: `0.5px solid ${isOu ? '#FDBA7440' : c.bordure}`
                  }}>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
                      <select value={item.ficheId} onChange={e => updateItem(sIdx, iIdx, 'ficheId', e.target.value)} style={{
                        flex: 1, padding: '8px 10px', borderRadius: '8px',
                        border: `0.5px solid ${c.bordure}`, fontSize: '13px',
                        background: 'white', outline: 'none', color: c.texte
                      }}>
                        <option value="">{t('cartes.form.chooseFiche')}</option>
                        {fiches.map(f => (
                          <option key={f.id} value={f.id}>{f.nom} {f.categorie ? `(${f.categorie})` : ''}</option>
                        ))}
                      </select>
                      {isOu && (
                        <div style={{ width: '100px' }}>
                          <input type="number" value={item.supplement} onChange={e => updateItem(sIdx, iIdx, 'supplement', e.target.value)}
                            placeholder={t('cartes.form.supplementPlaceholder')} step="0.01" min="0"
                            style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: `0.5px solid ${hasSup ? '#FDBA74' : c.bordure}`, fontSize: '13px', outline: 'none', color: c.texte, boxSizing: 'border-box' }}
                          />
                        </div>
                      )}
                      {section.items.length > 1 && (
                        <button onClick={() => removeItem(sIdx, iIdx)} style={{
                          background: 'transparent', border: 'none', color: '#A32D2D',
                          fontSize: '16px', cursor: 'pointer', padding: '2px 6px'
                        }}>×</button>
                      )}
                    </div>
                    <textarea value={item.description} onChange={e => updateItem(sIdx, iIdx, 'description', e.target.value)}
                      placeholder={t('cartes.form.dishDescriptionPlaceholder')}
                      rows={1}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: `0.5px solid ${c.bordure}`, fontSize: '12px', outline: 'none', resize: 'vertical', fontFamily: 'inherit', fontStyle: 'italic', color: c.texteMuted, boxSizing: 'border-box' }}
                    />
                    {fiche && (
                      <div style={{ fontSize: '11px', color: c.texteMuted, marginTop: '4px', display: 'flex', gap: '12px' }}>
                        <span>{isOu ? t('cartes.form.alternative') : t('cartes.form.included')} {t('cartes.form.costLabel')} <strong>{(fiche.cout_portion || 0).toFixed(2)} €</strong></span>
                        {isOu && hasSup && <span style={{ color: '#D97706' }}>{t('cartes.form.supplementValue', { val: Number(item.supplement).toFixed(0) })}</span>}
                        {isOu && !hasSup && <span style={{ color: '#D97706' }}>{t('cartes.form.freeChoice')}</span>}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}

            <button onClick={() => addItem(sIdx)} style={{
              background: 'transparent', border: `1px dashed ${c.bordure}`,
              borderRadius: '8px', padding: '8px', width: '100%',
              fontSize: '12px', color: c.texteMuted, cursor: 'pointer', marginTop: '4px'
            }}>{t('cartes.form.addDish')}</button>
          </div>
        ))}

        <button onClick={addSection} style={{
          background: c.accentClair, border: `1px dashed ${c.accent}`,
          borderRadius: '12px', padding: '14px', width: '100%',
          fontSize: '13px', color: c.accent, cursor: 'pointer',
          fontWeight: '500', marginBottom: '16px'
        }}>{t('cartes.form.addSection')}</button>

        {/* Récapitulatif */}
        <div style={{
          background: 'white', borderRadius: '12px', padding: '20px',
          border: `0.5px solid ${c.bordure}`, display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'flex-start'
        }}>
          <div>
            <div style={{ fontSize: '11px', color: c.texteMuted, fontWeight: '500', textTransform: 'uppercase' }}>{t('cartes.recap.materialCost')}</div>
            <div style={{ fontSize: '22px', fontWeight: '500', marginTop: '4px', color: c.texte }}>{coutMatiere.toFixed(2)} &euro;</div>
          </div>
          {totalSupplements > 0 && (
            <div>
              <div style={{ fontSize: '11px', color: '#D97706', fontWeight: '500', textTransform: 'uppercase' }}>{t('cartes.recap.ofWhichSupplement')}</div>
              <div style={{ fontSize: '22px', fontWeight: '500', marginTop: '4px', color: '#D97706' }}>+{totalSupplements.toFixed(0)} &euro;</div>
            </div>
          )}
          {totalSupplements > 0 ? (
            <>
              {ratioBase && (() => { const s = fcColor(ratioBase); return (
                <div style={{ background: s.bg, borderRadius: '8px', padding: '14px' }}>
                  <div style={{ fontSize: '11px', fontWeight: '500', textTransform: 'uppercase', color: s.color }}>{t('cartes.recap.ratioBase')}</div>
                  <div style={{ fontSize: '22px', fontWeight: '500', marginTop: '4px', color: s.color }}>{ratioBase} %</div>
                </div>
              )})()}
              {ratio && (() => { const s = fcColor(ratio); return (
                <div style={{ background: s.bg, borderRadius: '8px', padding: '14px' }}>
                  <div style={{ fontSize: '11px', fontWeight: '500', textTransform: 'uppercase', color: s.color }}>{t('cartes.recap.ratioWithSupplement')}</div>
                  <div style={{ fontSize: '22px', fontWeight: '500', marginTop: '4px', color: s.color }}>{ratio} %</div>
                </div>
              )})()}
            </>
          ) : (
            ratio && (() => {
              const s = fcColor(ratio)
              return (
                <div style={{ background: s.bg, borderRadius: '8px', padding: '14px' }}>
                  <div style={{ fontSize: '11px', fontWeight: '500', textTransform: 'uppercase', color: s.color }}>{t('cartes.recap.ratio')}</div>
                  <div style={{ fontSize: '22px', fontWeight: '500', marginTop: '4px', color: s.color }}>{ratio} %</div>
                </div>
              )
            })()
          )}
          {prixIndicatif && (
            <div style={{ background: c.vertClair, borderRadius: '8px', padding: '14px' }}>
              <div style={{ fontSize: '11px', color: c.vert, fontWeight: '500', textTransform: 'uppercase' }}>{t('cartes.recap.indicativePriceTTC')}</div>
              <div style={{ fontSize: '22px', fontWeight: '500', marginTop: '4px', color: c.vert }}>{prixIndicatif} &euro;</div>
              <div style={{ fontSize: '10px', color: c.vert, opacity: 0.8 }}>{t('cartes.recap.basedOn', { seuil: seuilVert })}</div>
            </div>
          )}
        </div>

        {couverts > 1 && (
          <CarteTotauxCouverts c={c} t={t} couverts={couverts}
            coutMatiere={coutMatiere} prixTotal={prixTotal} />
        )}

      </div>
    </div>
  )
}
