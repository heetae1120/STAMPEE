CREATE TABLE launch_decisions (
 topic text NOT NULL, version integer NOT NULL CHECK(version>0),
 state text NOT NULL CHECK(state IN ('draft','review','approved','planned','active','ended')),
 reference text NOT NULL, actor_id text NOT NULL REFERENCES accounts(id), created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(topic,version)
);
