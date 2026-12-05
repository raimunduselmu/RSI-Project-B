CREATE TABLE [mass_intentions] (
	[intention_id] uniqueidentifier CONSTRAINT [mass_intentions_intention_id_default] DEFAULT (NEWID()),
	[intention_code] nvarchar(30) NOT NULL,
	[requester_name] nvarchar(100) NOT NULL,
	[requester_phone] nvarchar(20) NOT NULL,
	[requester_email] nvarchar(150),
	[intention_type] nvarchar(20) NOT NULL,
	[intention_text] nvarchar(255) NOT NULL,
	[schedule_id] uniqueidentifier,
	[member_id] uniqueidentifier,
	[status] nvarchar(20) NOT NULL CONSTRAINT [mass_intentions_status_default] DEFAULT ('DIAJUKAN'),
	[decision_note] nvarchar(255),
	[decided_by] uniqueidentifier,
	[decided_at] datetime2,
	[created_at] datetime2 NOT NULL CONSTRAINT [mass_intentions_created_at_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [mass_intentions_pkey] PRIMARY KEY([intention_id]),
	CONSTRAINT [mass_intentions_intention_code_key] UNIQUE([intention_code])
);
--> statement-breakpoint
CREATE TABLE [pastoral_cares] (
	[care_id] uniqueidentifier CONSTRAINT [pastoral_cares_care_id_default] DEFAULT (NEWID()),
	[care_code] nvarchar(30) NOT NULL,
	[requester_name] nvarchar(100) NOT NULL,
	[requester_phone] nvarchar(20) NOT NULL,
	[requester_email] nvarchar(150),
	[care_type] nvarchar(20) NOT NULL,
	[need] nvarchar(255) NOT NULL,
	[scheduled_at] datetime2,
	[summary] nvarchar(max),
	[is_confidential] bit NOT NULL CONSTRAINT [pastoral_cares_is_confidential_default] DEFAULT ((1)),
	[status] nvarchar(20) NOT NULL CONSTRAINT [pastoral_cares_status_default] DEFAULT ('BARU'),
	[handled_by] uniqueidentifier,
	[created_at] datetime2 NOT NULL CONSTRAINT [pastoral_cares_created_at_default] DEFAULT (SYSUTCDATETIME()),
	[updated_at] datetime2,
	CONSTRAINT [pastoral_cares_pkey] PRIMARY KEY([care_id]),
	CONSTRAINT [pastoral_cares_care_code_key] UNIQUE([care_code])
);
--> statement-breakpoint
ALTER TABLE [mass_intentions] ADD CONSTRAINT [mass_intentions_schedule_id_liturgy_schedules_schedule_id_fk] FOREIGN KEY ([schedule_id]) REFERENCES [liturgy_schedules]([schedule_id]);--> statement-breakpoint
ALTER TABLE [mass_intentions] ADD CONSTRAINT [mass_intentions_member_id_members_member_id_fk] FOREIGN KEY ([member_id]) REFERENCES [members]([member_id]);--> statement-breakpoint
ALTER TABLE [mass_intentions] ADD CONSTRAINT [mass_intentions_decided_by_users_user_id_fk] FOREIGN KEY ([decided_by]) REFERENCES [users]([user_id]);--> statement-breakpoint
ALTER TABLE [pastoral_cares] ADD CONSTRAINT [pastoral_cares_handled_by_users_user_id_fk] FOREIGN KEY ([handled_by]) REFERENCES [users]([user_id]);