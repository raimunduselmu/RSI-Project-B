CREATE TABLE [document_access_roles] (
	[access_id] uniqueidentifier CONSTRAINT [document_access_roles_access_id_default] DEFAULT (NEWID()),
	[document_id] uniqueidentifier NOT NULL,
	[role_id] int NOT NULL,
	CONSTRAINT [document_access_roles_pkey] PRIMARY KEY([access_id])
);
--> statement-breakpoint
CREATE TABLE [document_categories] (
	[category_id] int IDENTITY(1, 1),
	[category_name] nvarchar(100) NOT NULL,
	CONSTRAINT [document_categories_pkey] PRIMARY KEY([category_id])
);
--> statement-breakpoint
CREATE TABLE [document_versions] (
	[version_id] uniqueidentifier CONSTRAINT [document_versions_version_id_default] DEFAULT (NEWID()),
	[document_id] uniqueidentifier NOT NULL,
	[version_no] int NOT NULL,
	[file_path] nvarchar(500) NOT NULL,
	[uploaded_by] uniqueidentifier NOT NULL,
	[uploaded_at] datetime2 NOT NULL CONSTRAINT [document_versions_uploaded_at_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [document_versions_pkey] PRIMARY KEY([version_id])
);
--> statement-breakpoint
CREATE TABLE [documents] (
	[document_id] uniqueidentifier CONSTRAINT [documents_document_id_default] DEFAULT (NEWID()),
	[title] nvarchar(150) NOT NULL,
	[category_id] int NOT NULL,
	[document_no] nvarchar(100),
	[document_date] date,
	[event_id] uniqueidentifier,
	[period_id] int,
	[classification] nvarchar(20) NOT NULL CONSTRAINT [documents_classification_default] DEFAULT ('INTERNAL'),
	[current_version] int NOT NULL CONSTRAINT [documents_current_version_default] DEFAULT ((1)),
	[created_at] datetime2 NOT NULL CONSTRAINT [documents_created_at_default] DEFAULT (SYSUTCDATETIME()),
	CONSTRAINT [documents_pkey] PRIMARY KEY([document_id])
);
--> statement-breakpoint
ALTER TABLE [document_access_roles] ADD CONSTRAINT [document_access_roles_document_id_documents_document_id_fk] FOREIGN KEY ([document_id]) REFERENCES [documents]([document_id]);--> statement-breakpoint
ALTER TABLE [document_access_roles] ADD CONSTRAINT [document_access_roles_role_id_roles_role_id_fk] FOREIGN KEY ([role_id]) REFERENCES [roles]([role_id]);--> statement-breakpoint
ALTER TABLE [document_versions] ADD CONSTRAINT [document_versions_document_id_documents_document_id_fk] FOREIGN KEY ([document_id]) REFERENCES [documents]([document_id]);--> statement-breakpoint
ALTER TABLE [document_versions] ADD CONSTRAINT [document_versions_uploaded_by_users_user_id_fk] FOREIGN KEY ([uploaded_by]) REFERENCES [users]([user_id]);--> statement-breakpoint
ALTER TABLE [documents] ADD CONSTRAINT [documents_category_id_document_categories_category_id_fk] FOREIGN KEY ([category_id]) REFERENCES [document_categories]([category_id]);--> statement-breakpoint
ALTER TABLE [documents] ADD CONSTRAINT [documents_period_id_periods_period_id_fk] FOREIGN KEY ([period_id]) REFERENCES [periods]([period_id]);