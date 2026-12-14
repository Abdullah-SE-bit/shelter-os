begin;

select plan(5);

select has_schema('app_private', 'the internal workspace schema exists');
select ok(not has_schema_privilege('anon', 'app_private', 'usage'), 'anonymous users cannot access the internal schema');
select ok(not has_schema_privilege('anon', 'app_private', 'create'), 'anonymous users cannot create internal objects');
select ok(not has_schema_privilege('authenticated', 'app_private', 'usage'), 'signed-in users cannot access the internal schema');
select ok(not has_schema_privilege('authenticated', 'app_private', 'create'), 'signed-in users cannot create internal objects');

select * from finish();

rollback;
