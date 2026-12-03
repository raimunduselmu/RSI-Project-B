CREATE TABLE [handovers] (
	[handover_id] uniqueidentifier CONSTRAINT [handovers_handover_id_default] DEFAULT (NEWID()),
	[period_id] int NOT NULL,
	[division_id] int NOT NULL,
	[receiver_name] nvarchar(150) NOT NULL,
	[next_period_name] nvarchar(20),
	[checklist] nvarchar(max) NOT NULL,
	[notes] nvarchar(255),
	[status] nvarchar(20) NOT NULL CONSTRAINT [handovers_status_default] DEFAULT ('MENUNGGU'),
	[submitted_by] uniqueidentifier NOT NULL,
	[decided_by] uniqueidentifier,
	[decided_at] datetime2,
	[decision_note] nvarchar(max),
	[created_at] datetime2 NOT NULL CONSTRAINT [handovers_created_at_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [handovers_pkey] PRIMARY KEY([handover_id])
);
--> statement-breakpoint
ALTER TABLE [handovers] ADD CONSTRAINT [handovers_period_id_periods_period_id_fk] FOREIGN KEY ([period_id]) REFERENCES [periods]([period_id]);--> statement-breakpoint
ALTER TABLE [handovers] ADD CONSTRAINT [handovers_division_id_divisions_division_id_fk] FOREIGN KEY ([division_id]) REFERENCES [divisions]([division_id]);--> statement-breakpoint
ALTER TABLE [handovers] ADD CONSTRAINT [handovers_submitted_by_users_user_id_fk] FOREIGN KEY ([submitted_by]) REFERENCES [users]([user_id]);--> statement-breakpoint
ALTER TABLE [handovers] ADD CONSTRAINT [handovers_decided_by_users_user_id_fk] FOREIGN KEY ([decided_by]) REFERENCES [users]([user_id]);