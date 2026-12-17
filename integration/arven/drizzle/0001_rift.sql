CREATE TABLE `rift_hits` (
	`cycle` integer NOT NULL,
	`turn` integer NOT NULL,
	`player` text NOT NULL,
	`hero` integer NOT NULL,
	`action` text NOT NULL,
	`damage` integer NOT NULL,
	PRIMARY KEY(`cycle`, `player`, `turn`),
	CONSTRAINT "hero_index" CHECK("rift_hits"."hero" between 0 and 81),
	CONSTRAINT "raid_action" CHECK("rift_hits"."action" in ('strike','special','parry')),
	CONSTRAINT "damage_range" CHECK("rift_hits"."damage" between 1 and 132)
);
