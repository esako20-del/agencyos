-- Net (manual) ALP per agent per month, keyed by year.
CREATE TABLE IF NOT EXISTS monthly_net (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id   UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  year       INTEGER NOT NULL CHECK (year BETWEEN 2020 AND 2100),
  month      INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  net_alp    NUMERIC(12,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (agent_id, year, month)
);
ALTER TABLE monthly_net ENABLE ROW LEVEL SECURITY;

-- Copy the existing 2026 manual numbers across (old monthly_alp column is left untouched)
INSERT INTO monthly_net (agent_id, year, month, net_alp)
SELECT a.id, 2026, m.idx, (a.monthly_alp::jsonb ->> (m.idx - 1))::numeric
FROM agents a
CROSS JOIN generate_series(1, 12) AS m(idx)
WHERE jsonb_typeof(a.monthly_alp::jsonb) = 'array'
  AND COALESCE((a.monthly_alp::jsonb ->> (m.idx - 1))::numeric, 0) > 0
ON CONFLICT (agent_id, year, month) DO NOTHING;
