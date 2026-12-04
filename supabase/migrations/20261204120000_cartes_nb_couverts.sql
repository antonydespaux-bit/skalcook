-- ============================================================================
-- Cartes / menus à prix fixe : nombre de couverts.
--
-- Le prix de base et le coût matière restent saisis PAR PERSONNE ; le nombre
-- de couverts sert à afficher les totaux (coût matière, prix, marge) pour un
-- groupe. Défaut 1 : les cartes existantes ne changent pas.
-- Colonne ajoutée à une table existante : GRANT et RLS déjà en place.
-- ============================================================================

ALTER TABLE public.cartes
  ADD COLUMN IF NOT EXISTS nb_couverts integer NOT NULL DEFAULT 1;

ALTER TABLE public.cartes DROP CONSTRAINT IF EXISTS cartes_nb_couverts_check;
ALTER TABLE public.cartes ADD CONSTRAINT cartes_nb_couverts_check CHECK (nb_couverts >= 1);
