-- Execute ANTES de subir a versão que cria a restrição única uk_transactions_recurring_date.
-- Mantém apenas a primeira transação de cada (recurring_id, date) e apaga as repetidas
-- geradas por requisições simultâneas. Faça backup antes (mysqldump).
--
-- 1) Conferir quantas duplicadas existem:
SELECT recurring_id, `date`, COUNT(*) AS qtd
FROM transactions
WHERE recurring_id IS NOT NULL
GROUP BY recurring_id, `date`
HAVING COUNT(*) > 1;

-- 2) Apagar as repetidas (mantém a de menor id):
DELETE t FROM transactions t
JOIN transactions keep
  ON keep.recurring_id = t.recurring_id
 AND keep.`date` = t.`date`
 AND keep.id < t.id
WHERE t.recurring_id IS NOT NULL;

-- 3) Ajustar o contador das recorrências para refletir o que realmente existe:
UPDATE recurring_transactions r
SET generated_occurrences = (SELECT COUNT(*) FROM transactions t WHERE t.recurring_id = r.id);
