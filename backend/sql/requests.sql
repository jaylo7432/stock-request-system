//requisttion header : one per request , tracks overall//

CREATE TABLE requests (
    id                      NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    requester_id            NUMBER NOT NULL,
    branch_id               NUMBER,
    note                    VARCHAR(500),
    status                  VARCHAR(40) DEFAULT 'pending_dept_approval' NOT NULL,
    dept_approved_by        NUMBER,
    dept_approved_at        TIMESTAMP,
    dept_reject_reason      VARCHAR2(500),
    warehouse_confirmed_by  NUMBER,
    warehouse_confirmed_at  TIMESTAMP
    created_at              TIMESTAMP DEFAULT SYSTIMESTAMP
   
);

ALTER TABLE requests ADD CONSTRAINT fk_requests_requester FOREIGN KEY (requester_id) REFERENCES users(id);
ALTER TABLE requests ADD CONSTRAINT fk_requests_branch FOREIGN KEY (branch_id) REFERENCES branches(id);
ALTER TABLE requests ADD CONSTRAINT fk_requests_dept_approver FOREIGN KEY (dept_approved_by) REFERENCES users(id);
ALTER TABLE requests ADD CONSTRAINT fk_requests_wh_approver FOREIGN KEY (warehouse_confirmed_by) REFERENCES users(id);

CREATE TABLE request_items (
    id                      NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id              NUMBER NOT NULL,
    item_id                 NUMBER NOT NULL,
    qty_reqested            NUMBER NOT NULL
);


ALTER TABLE request_items ADD CONSTRAINT fk_reqitems_request FOREIGN KEY (request_id) REFERENCES requests(id);
ALTER TABLE request_items ADD CONSTRAINT fk_reqitems_item FOREIGN KEY (item_id) REFERENCES items(id);

 CREATE TABLE request_item_fullfillment (
    id                      NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_item_id         NUMBER NOT NULL,
    qty_fulfilled           NUMBER NOT NULL,
    unit_cost_snapshot      NUMBER(12,4) NOT NULL,
    reason                  VARCHAR2(500),
    fulfilled_by            NUMBER,
    fulfilled_at            TIMESTAMP DEFAULT SYSTIMESTAMP
 );

 ALTER TABLE request_item_fulfillment ADD CONSTRAINT fk_fulfill_reqitem FOREIGN KEY (request_item_id) REFERENCES request_items(id);
ALTER TABLE request_item_fulfillment ADD CONSTRAINT fk_fulfill_user FOREIGN KEY (fulfilled_by) REFERENCES users(id);