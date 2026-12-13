-- Only a native database is bound during explicit migration.
CREATE TABLE runtime_environment (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  mode text NOT NULL CHECK(mode IN ('development','test','staging','production'))
);
