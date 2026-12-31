create table "people" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" integer not null, "image" text, "createdAt" date not null, "updatedAt" date not null);

create table "people_sessions" ("id" text not null primary key, "expiresAt" date not null, "token" text not null unique, "createdAt" date not null, "updatedAt" date not null, "ipAddress" text, "userAgent" text, "userId" text not null references "people" ("id") on delete cascade);

create table "people_accounts" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "people" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" date, "refreshTokenExpiresAt" date, "scope" text, "password" text, "createdAt" date not null, "updatedAt" date not null);

create table "people_links" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" date not null, "createdAt" date not null, "updatedAt" date not null);

create index "people_sessions_userId_idx" on "people_sessions" ("userId");

create index "people_accounts_userId_idx" on "people_accounts" ("userId");

create index "people_links_identifier_idx" on "people_links" ("identifier");

CREATE TABLE `link_asks` (
	`who` text NOT NULL,
	`at` integer NOT NULL
);
CREATE INDEX `link_asks_who` ON `link_asks` (`who`, `at`);
