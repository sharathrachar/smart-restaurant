-- SmartTable AI - PostgreSQL Database Schema
-- Compatible with PostgreSQL 14+

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(160) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL CHECK (role IN ('admin', 'manager', 'waiter', 'cleaning')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    shift_status VARCHAR(32) NOT NULL DEFAULT 'on_duty',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS restaurant_tables (
    id SERIAL PRIMARY KEY,
    table_number VARCHAR(20) UNIQUE NOT NULL,
    zone VARCHAR(64) NOT NULL DEFAULT 'Main Dining',
    capacity INTEGER NOT NULL DEFAULT 4,
    status VARCHAR(32) NOT NULL DEFAULT 'available'
        CHECK (status IN ('available', 'occupied', 'needs_cleaning', 'reserved')),
    pos_x DOUBLE PRECISION NOT NULL DEFAULT 10.0,
    pos_y DOUBLE PRECISION NOT NULL DEFAULT 10.0,
    width DOUBLE PRECISION NOT NULL DEFAULT 12.0,
    height DOUBLE PRECISION NOT NULL DEFAULT 12.0,
    camera_roi JSONB,
    detected_people_count INTEGER NOT NULL DEFAULT 0,
    detection_source VARCHAR(32) NOT NULL DEFAULT 'manual',
    assigned_waiter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    occupied_since TIMESTAMP WITH TIME ZONE,
    waiter_responded_at TIMESTAMP WITH TIME ZONE,
    cleaning_since TIMESTAMP WITH TIME ZONE,
    reserved_for VARCHAR(120),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS alerts (
    id SERIAL PRIMARY KEY,
    table_id INTEGER NOT NULL REFERENCES restaurant_tables(id) ON DELETE CASCADE,
    alert_type VARCHAR(48) NOT NULL
        CHECK (alert_type IN ('waiter_response_overdue', 'cleaning_required', 'ai_anomaly', 'queue_ready')),
    severity VARCHAR(24) NOT NULL DEFAULT 'warning'
        CHECK (severity IN ('info', 'warning', 'critical')),
    message TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'resolved')),
    assigned_staff_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    triggered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP WITH TIME ZONE,
    resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS queue_entries (
    id SERIAL PRIMARY KEY,
    customer_name VARCHAR(120) NOT NULL,
    party_size INTEGER NOT NULL DEFAULT 2,
    phone VARCHAR(40),
    preferences VARCHAR(120),
    status VARCHAR(24) NOT NULL DEFAULT 'waiting'
        CHECK (status IN ('waiting', 'seated', 'cancelled', 'no_show')),
    recommended_table_id INTEGER REFERENCES restaurant_tables(id) ON DELETE SET NULL,
    estimated_wait_minutes INTEGER NOT NULL DEFAULT 10,
    joined_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    seated_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS staff_tasks (
    id SERIAL PRIMARY KEY,
    title VARCHAR(180) NOT NULL,
    description TEXT,
    task_type VARCHAR(32) NOT NULL
        CHECK (task_type IN ('serve_table', 'clean_table', 'check_alert', 'seat_party', 'general')),
    table_id INTEGER REFERENCES restaurant_tables(id) ON DELETE CASCADE,
    assigned_to_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    priority VARCHAR(24) NOT NULL DEFAULT 'medium'
        CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    status VARCHAR(24) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'in_progress', 'completed')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE
);

CREATE TABLE IF NOT EXISTS table_sessions (
    id SERIAL PRIMARY KEY,
    table_id INTEGER NOT NULL REFERENCES restaurant_tables(id) ON DELETE CASCADE,
    party_size INTEGER NOT NULL DEFAULT 2,
    waiter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    seated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    waiter_responded_at TIMESTAMP WITH TIME ZONE,
    vacated_at TIMESTAMP WITH TIME ZONE,
    cleaned_at TIMESTAMP WITH TIME ZONE,
    wait_duration_seconds INTEGER NOT NULL DEFAULT 0,
    occupancy_duration_seconds INTEGER NOT NULL DEFAULT 0,
    waiter_response_seconds INTEGER,
    detection_source VARCHAR(32) NOT NULL DEFAULT 'manual'
);

CREATE TABLE IF NOT EXISTS camera_sources (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    source_type VARCHAR(32) NOT NULL CHECK (source_type IN ('demo', 'upload', 'webcam', 'rtsp')),
    source_uri VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    last_frame_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS system_settings (
    id SERIAL PRIMARY KEY,
    restaurant_name VARCHAR(160) NOT NULL DEFAULT 'SmartTable Bistro',
    waiter_alert_threshold_seconds INTEGER NOT NULL DEFAULT 300,
    cleaning_avg_seconds INTEGER NOT NULL DEFAULT 240,
    ai_confidence_threshold DOUBLE PRECISION NOT NULL DEFAULT 0.40,
    auto_update_tables BOOLEAN NOT NULL DEFAULT TRUE,
    demo_mode_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
