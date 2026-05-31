# AppMayda Supabase Migrations

`database/supabase-schema.sql` remains the complete schema for a fresh Supabase project.
These migrations are incremental scripts for projects that already exist.

Apply them in numeric order from the Supabase SQL editor:

1. `001_catalog_security.sql`
2. `002_timestamps_and_order_status_rules.sql`
3. `003_customer_order_coupon_validation.sql`
4. `004_admin_operations_foundation.sql`
5. `005_admin_realtime.sql`
6. `006_harden_admin_roles_and_outbox.sql`
7. `007_inventory_consistency_and_diagnostics.sql`
8. `008_advanced_admin_security.sql`
9. `009_customer_order_client_created_at.sql`
10. `010_order_status_history.sql`
11. `011_server_audit_events.sql`
12. `012_admin_rpc_idempotency.sql`
13. `013_cash_snapshot_and_courier_history.sql`
14. `014_stock_reservation_and_payment_status.sql`
15. `015_payment_proofs_and_history.sql`
16. `016_payment_proof_retry_and_operation_dedupe.sql`
17. `017_private_payment_proofs.sql`
18. `018_admin_audit_and_rls_hardening.sql`
19. `019_backup_runs_and_error_observability.sql`
20. `020_payment_review_status.sql`
21. `021_privacy_retention_cleanup.sql`
22. `022_operational_notifications_and_cash_shifts.sql`
23. `023_customer_payment_proof_attach_rpc.sql`
24. `024_orphan_payment_proof_retention.sql`
25. `025_public_rpc_rate_limits_and_schema_migrations.sql`
26. `026_edge_payment_proof_upload_and_rate_limit_alerts.sql`
27. `027_operational_health_panel_and_external_alerts.sql`
28. `028_operational_alert_acknowledgements_and_runbooks.sql`
29. `029_operational_health_cron_and_alert_history.sql`
30. `030_operational_health_runs_and_deadman.sql`
31. `031_marketing_campaign_settings.sql`
32. `032_operating_expenses_accounting.sql`
33. `033_fine_grained_admin_security.sql`
34. `034_multi_store_and_digital_payment_ledger.sql`
35. `035_product_archive_metadata.sql`
36. `036_approval_requests_product_images_and_returns_workflow.sql`
37. `037_order_claims_approval_rpc_and_product_image_hygiene.sql`
38. `038_realtime_permissions_ledger_cash_inventory_lots.sql`
39. `039_presence_locks_pos_config_snapshots.sql`
40. `040_admin_rpc_indexes_immutable_audit_snapshots.sql`
41. `041_admin_platform_flags_observability_inbox_warehouse_stores.sql`
42. `042_admin_entity_timeline_conflicts_commands_bulk_undo_sla.sql`
43. `043_admin_rules_catalog_picking_bank_purchase_customer_profit.sql`
44. `044_admin_growth_intelligence_snapshots.sql`
45. `045_admin_optimization_snapshots.sql`
46. `046_owner_copilot_snapshots.sql`
47. `047_admin_reliability_training.sql`
48. `048_admin_governance_controls.sql`
49. `049_admin_financial_control.sql`

From migration 025 onward, the real database also records applied versions in `public.schema_migrations`.
After applying a migration, run `npm run release:migrations` and `npm run validate` locally before testing production flows. The migration check fails when a numbered file is missing from this README or from the consolidated schema.
