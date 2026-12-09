-- User paass Stockreq#2026Pass (ku muk luem)
CREATE TABLE users (
  id            NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username      VARCHAR2(50) UNIQUE NOT NULL,
  password_hash VARCHAR2(255) NOT NULL,
  full_name     VARCHAR2(150),
  phone         VARCHAR2(30),
  date_of_birth DATE,
  photo_path    VARCHAR2(255),
  department_id NUMBER,
  branch_id     NUMBER,
  role          VARCHAR2(30) NOT NULL, -- requester / dept_head / warehouse_staff / warehouse_head / admin
  active        NUMBER(1) DEFAULT 1,
  created_at    TIMESTAMP DEFAULT SYSTIMESTAMP
);

-- Departmant (แค่ label ไม่ผูกสิทธิ์)
CREATE TABLE departments (
  id    NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  VARCHAR2(150) NOT NULL
);

-- Branch
CREATE TABLE branches (
  id    NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  VARCHAR2(150) NOT NULL
);

-- units (hua nuay)
CREATE TABLE item_units (
  id    NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  VARCHAR2(50) NOT NULL
);

-- categorise
CREATE TABLE item_categories (
  id    NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  VARCHAR2(150) NOT NULL
);

ALTER TABLE users ADD CONSTRAINT fk_users_dept FOREIGN KEY (department_id) REFERENCES departments(id);
ALTER TABLE users ADD CONSTRAINT fk_users_branch FOREIGN KEY (branch_id) REFERENCES branches(id);