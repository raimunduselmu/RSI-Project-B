CREATE TABLE [liturgy_assignments] (
	[assignment_id] uniqueidentifier CONSTRAINT [liturgy_assignments_assignment_id_default] DEFAULT (NEWID()),
	[schedule_id] uniqueidentifier NOT NULL,
	[role_type_id] int NOT NULL,
	[member_id] uniqueidentifier NOT NULL,
	[confirm_status] nvarchar(20) NOT NULL CONSTRAINT [liturgy_assignments_confirm_status_default] DEFAULT ('MENUNGGU'),
	[assigned_at] datetime2 NOT NULL CONSTRAINT [liturgy_assignments_assigned_at_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [liturgy_assignments_pkey] PRIMARY KEY([assignment_id])
);
--> statement-breakpoint
CREATE TABLE [liturgy_role_types] (
	[role_type_id] int IDENTITY(1, 1),
	[role_name] nvarchar(150) NOT NULL,
	[description] nvarchar(max),
	CONSTRAINT [liturgy_role_types_pkey] PRIMARY KEY([role_type_id]),
	CONSTRAINT [liturgy_role_types_role_name_key] UNIQUE([role_name])
);
--> statement-breakpoint
CREATE TABLE [liturgy_schedules] (
	[schedule_id] uniqueidentifier CONSTRAINT [liturgy_schedules_schedule_id_default] DEFAULT (NEWID()),
	[title] nvarchar(150) NOT NULL,
	[worship_type] nvarchar(20) NOT NULL,
	[room_id] int NOT NULL,
	[start_at] datetime2 NOT NULL,
	[end_at] datetime2 NOT NULL,
	[celebrant_id] uniqueidentifier,
	[status] nvarchar(20) NOT NULL CONSTRAINT [liturgy_schedules_status_default] DEFAULT ('DRAFT'),
	[period_id] int NOT NULL,
	CONSTRAINT [liturgy_schedules_pkey] PRIMARY KEY([schedule_id])
);
--> statement-breakpoint
CREATE TABLE [worship_orders] (
	[order_id] uniqueidentifier CONSTRAINT [worship_orders_order_id_default] DEFAULT (NEWID()),
	[schedule_id] uniqueidentifier NOT NULL,
	[content] nvarchar(max),
	[file_path] nvarchar(255),
	[revision_no] int NOT NULL CONSTRAINT [worship_orders_revision_no_default] DEFAULT ((1)),
	CONSTRAINT [worship_orders_pkey] PRIMARY KEY([order_id])
);
--> statement-breakpoint
CREATE TABLE [member_records] (
	[record_id] uniqueidentifier CONSTRAINT [member_records_record_id_default] DEFAULT (NEWID()),
	[member_id] uniqueidentifier NOT NULL,
	[record_type] nvarchar(20) NOT NULL,
	[title] nvarchar(150) NOT NULL,
	[record_date] date NOT NULL,
	[period_id] int NOT NULL,
	[note] nvarchar(255),
	[corrects_record_id] uniqueidentifier,
	[created_at] datetime2 NOT NULL CONSTRAINT [member_records_created_at_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [member_records_pkey] PRIMARY KEY([record_id])
);
--> statement-breakpoint
CREATE TABLE [sacraments] (
	[sacrament_id] uniqueidentifier CONSTRAINT [sacraments_sacrament_id_default] DEFAULT (NEWID()),
	[member_id] uniqueidentifier NOT NULL,
	[sacrament_type] nvarchar(30) NOT NULL,
	[sacrament_date] date NOT NULL,
	[place] nvarchar(150),
	[note] nvarchar(255),
	[created_at] datetime2 NOT NULL CONSTRAINT [sacraments_created_at_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [sacraments_pkey] PRIMARY KEY([sacrament_id])
);
--> statement-breakpoint
CREATE TABLE [donation_corrections] (
	[correction_id] uniqueidentifier CONSTRAINT [donation_corrections_correction_id_default] DEFAULT (NEWID()),
	[donation_id] uniqueidentifier NOT NULL,
	[reason] nvarchar(255) NOT NULL,
	[old_values] nvarchar(max) NOT NULL,
	[new_values] nvarchar(max) NOT NULL,
	[corrected_by] uniqueidentifier NOT NULL,
	[created_at] datetime2 NOT NULL CONSTRAINT [donation_corrections_created_at_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [donation_corrections_pkey] PRIMARY KEY([correction_id])
);
--> statement-breakpoint
CREATE TABLE [donations] (
	[donation_id] uniqueidentifier CONSTRAINT [donations_donation_id_default] DEFAULT (NEWID()),
	[donation_type] nvarchar(20) NOT NULL,
	[donor_id] int,
	[amount] decimal(15,2),
	[item_name] nvarchar(150),
	[item_category_id] int,
	[quantity] int NOT NULL CONSTRAINT [donations_quantity_default] DEFAULT ((1)),
	[asset_id] uniqueidentifier,
	[received_date] date NOT NULL,
	[period_id] int NOT NULL,
	[recorded_by] uniqueidentifier NOT NULL,
	[note] nvarchar(max),
	[created_at] datetime2 NOT NULL CONSTRAINT [donations_created_at_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [donations_pkey] PRIMARY KEY([donation_id])
);
--> statement-breakpoint
CREATE TABLE [donors] (
	[donor_id] int IDENTITY(1, 1),
	[donor_name] nvarchar(150) NOT NULL,
	[phone] nvarchar(20),
	[email] nvarchar(150),
	[consent_public] bit NOT NULL CONSTRAINT [donors_consent_public_default] DEFAULT ((0)),
	[created_at] datetime2 NOT NULL CONSTRAINT [donors_created_at_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [donors_pkey] PRIMARY KEY([donor_id])
);
--> statement-breakpoint
CREATE TABLE [announcements] (
	[announcement_id] uniqueidentifier CONSTRAINT [announcements_announcement_id_default] DEFAULT (NEWID()),
	[title] nvarchar(150) NOT NULL,
	[message] nvarchar(max) NOT NULL,
	[channel] nvarchar(50) NOT NULL,
	[target_group] nvarchar(50) NOT NULL,
	[publish_at] datetime2 NOT NULL,
	[template_id] int,
	[status] nvarchar(20) NOT NULL CONSTRAINT [announcements_status_default] DEFAULT ('TERJADWAL'),
	[published_at] datetime2,
	[processing_at] datetime2,
	[last_error] nvarchar(255),
	[created_by] uniqueidentifier NOT NULL,
	[created_at] datetime2 NOT NULL CONSTRAINT [announcements_created_at_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [announcements_pkey] PRIMARY KEY([announcement_id])
);
--> statement-breakpoint
CREATE TABLE [notification_templates] (
	[template_id] int IDENTITY(1, 1),
	[template_name] nvarchar(150) NOT NULL,
	[channel] nvarchar(20) NOT NULL,
	[body] nvarchar(max) NOT NULL,
	CONSTRAINT [notification_templates_pkey] PRIMARY KEY([template_id]),
	CONSTRAINT [notification_templates_template_name_key] UNIQUE([template_name])
);
--> statement-breakpoint
ALTER TABLE [notification_logs] ADD [locked_at] datetime2;--> statement-breakpoint
ALTER TABLE [members] ADD [notification_consent] bit NOT NULL CONSTRAINT [members_notification_consent_default] DEFAULT ((0));--> statement-breakpoint
ALTER TABLE [members] ADD [notification_consent_updated_at] datetime2;--> statement-breakpoint
ALTER TABLE [liturgy_assignments] ADD CONSTRAINT [liturgy_assignments_schedule_id_liturgy_schedules_schedule_id_fk] FOREIGN KEY ([schedule_id]) REFERENCES [liturgy_schedules]([schedule_id]);--> statement-breakpoint
ALTER TABLE [liturgy_assignments] ADD CONSTRAINT [liturgy_assignments_role_type_id_liturgy_role_types_role_type_id_fk] FOREIGN KEY ([role_type_id]) REFERENCES [liturgy_role_types]([role_type_id]);--> statement-breakpoint
ALTER TABLE [liturgy_assignments] ADD CONSTRAINT [liturgy_assignments_member_id_members_member_id_fk] FOREIGN KEY ([member_id]) REFERENCES [members]([member_id]);--> statement-breakpoint
ALTER TABLE [liturgy_schedules] ADD CONSTRAINT [liturgy_schedules_room_id_rooms_room_id_fk] FOREIGN KEY ([room_id]) REFERENCES [rooms]([room_id]);--> statement-breakpoint
ALTER TABLE [liturgy_schedules] ADD CONSTRAINT [liturgy_schedules_celebrant_id_members_member_id_fk] FOREIGN KEY ([celebrant_id]) REFERENCES [members]([member_id]) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE [liturgy_schedules] ADD CONSTRAINT [liturgy_schedules_period_id_periods_period_id_fk] FOREIGN KEY ([period_id]) REFERENCES [periods]([period_id]);--> statement-breakpoint
ALTER TABLE [worship_orders] ADD CONSTRAINT [worship_orders_schedule_id_liturgy_schedules_schedule_id_fk] FOREIGN KEY ([schedule_id]) REFERENCES [liturgy_schedules]([schedule_id]);--> statement-breakpoint
ALTER TABLE [member_records] ADD CONSTRAINT [member_records_member_id_members_member_id_fk] FOREIGN KEY ([member_id]) REFERENCES [members]([member_id]);--> statement-breakpoint
ALTER TABLE [member_records] ADD CONSTRAINT [member_records_period_id_periods_period_id_fk] FOREIGN KEY ([period_id]) REFERENCES [periods]([period_id]);--> statement-breakpoint
ALTER TABLE [sacraments] ADD CONSTRAINT [sacraments_member_id_members_member_id_fk] FOREIGN KEY ([member_id]) REFERENCES [members]([member_id]);--> statement-breakpoint
ALTER TABLE [donation_corrections] ADD CONSTRAINT [donation_corrections_donation_id_donations_donation_id_fk] FOREIGN KEY ([donation_id]) REFERENCES [donations]([donation_id]);--> statement-breakpoint
ALTER TABLE [donation_corrections] ADD CONSTRAINT [donation_corrections_corrected_by_users_user_id_fk] FOREIGN KEY ([corrected_by]) REFERENCES [users]([user_id]);--> statement-breakpoint
ALTER TABLE [donations] ADD CONSTRAINT [donations_donor_id_donors_donor_id_fk] FOREIGN KEY ([donor_id]) REFERENCES [donors]([donor_id]) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE [donations] ADD CONSTRAINT [donations_item_category_id_asset_categories_category_id_fk] FOREIGN KEY ([item_category_id]) REFERENCES [asset_categories]([category_id]);--> statement-breakpoint
ALTER TABLE [donations] ADD CONSTRAINT [donations_period_id_periods_period_id_fk] FOREIGN KEY ([period_id]) REFERENCES [periods]([period_id]);--> statement-breakpoint
ALTER TABLE [donations] ADD CONSTRAINT [donations_recorded_by_users_user_id_fk] FOREIGN KEY ([recorded_by]) REFERENCES [users]([user_id]);--> statement-breakpoint
ALTER TABLE [announcements] ADD CONSTRAINT [announcements_template_id_notification_templates_template_id_fk] FOREIGN KEY ([template_id]) REFERENCES [notification_templates]([template_id]);--> statement-breakpoint
ALTER TABLE [announcements] ADD CONSTRAINT [announcements_created_by_users_user_id_fk] FOREIGN KEY ([created_by]) REFERENCES [users]([user_id]);