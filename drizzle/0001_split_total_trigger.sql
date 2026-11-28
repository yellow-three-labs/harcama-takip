-- Kısmi eklemeye izin verilirken toplamın ana tutarı aşmaması DB katmanında zorunlu kılınır.
-- Kesin eşitlik, tüm alt kalemler eklendikten sonra aynı SQLite transaction'ında kontrol edilir.
CREATE TRIGGER IF NOT EXISTS split_total_on_insert
BEFORE INSERT ON transaction_splits
FOR EACH ROW
WHEN NEW.deleted_at IS NULL
BEGIN
  SELECT CASE WHEN
    COALESCE((
      SELECT SUM(amount_minor) FROM transaction_splits
      WHERE transaction_id = NEW.transaction_id AND deleted_at IS NULL
    ), 0) + NEW.amount_minor > (
      SELECT amount_minor FROM transactions WHERE id = NEW.transaction_id AND deleted_at IS NULL
    )
  THEN RAISE(ABORT, 'Alt kalemlerin toplamı ana tutarı aşamaz')
  END;
END;

CREATE TRIGGER IF NOT EXISTS split_total_on_update
BEFORE UPDATE ON transaction_splits
FOR EACH ROW
WHEN NEW.deleted_at IS NULL
BEGIN
  SELECT CASE WHEN
    COALESCE((
      SELECT SUM(amount_minor) FROM transaction_splits
      WHERE transaction_id = NEW.transaction_id AND deleted_at IS NULL AND id <> NEW.id
    ), 0) + NEW.amount_minor > (
      SELECT amount_minor FROM transactions WHERE id = NEW.transaction_id AND deleted_at IS NULL
    )
  THEN RAISE(ABORT, 'Alt kalemlerin toplamı ana tutarı aşamaz')
  END;
END;
