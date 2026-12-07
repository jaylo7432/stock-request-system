CREATE TABLE Items (
    id              NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name            VARCHAR2(200) NOT NULL,
    unit_id         NUMBER NOT NULL,
    category_id     NUMBER,
    qty_on_hand     NUMBER DEFAULT 0 NOT NULL,
    avg_cost        NUMBER (12,4) DEFAULT 0 NOT NULL,
    min_stock_alert NUMBER DEFAULT 0,
    active          NUMBER(1) DEFAULT 1,
    created_at      TIMESTAMP DEFAULT SYSTIMESTAMP
);

ALTER TABLE items ADD CONSTRAINT fk_items_nit FOREIGN KEY (unit_id) REFERENCES item_units(id);
ALTER TABLE items ADD CONSTRAINT fk_items_category FOREIGN KEY (category_id) REFERENCES item_categories(id);


-- ประวัติการรับของเข้าสต็อก (ล็อตการซื้อแต่ละครั้ง)
CREATE TABLE stock_in_batches (
  id              NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id         NUMBER NOT NULL,
  qty             NUMBER NOT NULL,
  unit_cost       NUMBER(12,4) NOT NULL,
  received_date   DATE DEFAULT SYSDATE NOT NULL,
  received_by     NUMBER,
  note            VARCHAR2(500),
  created_at      TIMESTAMP DEFAULT SYSTIMESTAMP
);

ALTER TABLE stock_in_batches ADD CONSTRAINT fk_stockin_item FOREIGN KEY (item_id) REFERENCES items(id);
ALTER TABLE stock_in_batches ADD CONSTRAINT fk_stockin_user FOREIGN KEY (received_by) REFERENCES users(id);