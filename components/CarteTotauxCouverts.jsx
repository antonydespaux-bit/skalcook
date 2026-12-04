'use client'

// Bandeau « Total pour N couverts » d'une carte / d'un menu à prix fixe.
// Les prix et coûts de la carte sont saisis par personne : ici on les
// multiplie par le nombre de couverts. Le ratio ne change pas avec N, il
// n'est donc pas répété. HT = TTC / 1,10, comme le ratio de la page.

export default function CarteTotauxCouverts({ c, t, couverts, coutMatiere, prixTotal, style }) {
  const coutTotal = coutMatiere * couverts
  const prixTotalGroupe = prixTotal * couverts
  const marge = prixTotalGroupe / 1.10 - coutTotal

  const cases = [
    { label: t('cartes.recap.materialCostTotal'), value: coutTotal },
    ...(prixTotal > 0 ? [
      { label: t('cartes.recap.priceTotal'), value: prixTotalGroupe },
      { label: t('cartes.costPrint.grossMargin'), value: marge },
    ] : []),
  ]

  return (
    <div style={{
      background: 'white', borderRadius: '12px', padding: '20px', marginTop: '12px',
      border: `0.5px solid ${c.bordure}`, ...style,
    }}>
      <div style={{ fontSize: '11px', color: c.accent, textTransform: 'uppercase', letterSpacing: '2px', fontWeight: '600', marginBottom: '12px' }}>
        {t('cartes.recap.totalFor', { count: couverts })}
      </div>
      <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
        {cases.map(cs => (
          <div key={cs.label}>
            <div style={{ fontSize: '11px', color: c.texteMuted, fontWeight: '500', textTransform: 'uppercase' }}>{cs.label}</div>
            <div style={{ fontSize: '22px', fontWeight: '500', marginTop: '4px', color: c.texte }}>{cs.value.toFixed(2)} &euro;</div>
          </div>
        ))}
      </div>
    </div>
  )
}
