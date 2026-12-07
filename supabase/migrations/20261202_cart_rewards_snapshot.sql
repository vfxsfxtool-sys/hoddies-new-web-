-- ============================================================================
-- ZORVIQUE Additive Upgrade Migration:
--   Cart Rewards Multi-Tier Milestone Snapshot on public.store_orders
-- Safe & non-destructive: preserves all existing settings & order records.
-- Note: store_settings.settings (JSONB) already stores cartRewardsEnabled,
--       cartRewardsRotatingMessagesEnabled, and cartRewardMilestones without
--       creating duplicate tables.
-- ============================================================================

begin;

alter table public.store_orders
  add column if not exists reward_snapshot jsonb;

-- Non-destructive backfill for existing orders carrying discount or meta snapshot
update public.store_orders o
set reward_snapshot = coalesce(
  o.customer->'_meta'->'rewardSnapshot',
  jsonb_strip_nulls(
    jsonb_build_object(
      'freeShippingUnlocked', (o.shipping_pkr = 0),
      'discountRewardType', case
        when o.discount_type = 'fixed' then 'fixed_discount'
        when o.discount_type = 'threshold' then 'percentage_discount'
        else null
      end,
      'discountPct', o.discount_pct,
      'discountAmountPkr', o.discount_pkr,
      'discountTargetSubtotalPkr', o.threshold_min_subtotal_pkr,
      'unlockedMilestoneIds', '[]'::jsonb
    )
  )
)
where o.reward_snapshot is null
  and (o.discount_pkr > 0 or (o.customer->'_meta'->'rewardSnapshot') is not null);

commit;
