-- =============================================================================
-- 04_functions/08_ai_platform_fn.sql
-- Token usage USD cost calculation trigger function and zero-knowledge AI
-- provider / preset usage helper functions.
-- =============================================================================

-- 1. Automated USD Cost Calculation on token_usage_logs INSERT
CREATE OR REPLACE FUNCTION trigger_calc_token_usage_cost()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_model RECORD;
BEGIN
  NEW.total_tokens := COALESCE(NEW.input_tokens, 0) + COALESCE(NEW.output_tokens, 0);

  IF COALESCE(NEW.provider_cost_usd, 0) > 0 THEN
    IF COALESCE(NEW.cost_estimate, 0) = 0 THEN
      NEW.cost_estimate := COALESCE(NEW.billed_cost_usd, NEW.provider_cost_usd);
    END IF;
    RETURN NEW;
  END IF;

  SELECT price_input_per_1m, price_output_per_1m INTO v_model
  FROM ai_models WHERE model_id = NEW.model;

  IF v_model.price_input_per_1m IS NOT NULL THEN
    NEW.provider_cost_usd := ROUND(
      (NEW.input_tokens::numeric * v_model.price_input_per_1m / 1000000.0) +
      (NEW.output_tokens::numeric * v_model.price_output_per_1m / 1000000.0),
      6
    );
  END IF;

  IF COALESCE(NEW.billed_cost_usd, 0) = 0 THEN
    NEW.billed_cost_usd := NEW.provider_cost_usd;
  END IF;
  NEW.cost_estimate := NEW.billed_cost_usd;
  RETURN NEW;
END;
$$;

-- 2. Check AI Provider Active Status Without Exposing ai_providers to Owner Role
CREATE OR REPLACE FUNCTION fn_is_ai_provider_active(p_provider_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN p_provider_id IS NULL THEN true
    ELSE COALESCE((SELECT is_active FROM ai_providers WHERE id = p_provider_id), false)
  END;
$$;

-- 3. Zero-Knowledge Preset Usage Counter for Admin Soft-Guard Deletion
CREATE OR REPLACE FUNCTION fn_count_preset_usage(p_preset_code text, p_model_id text)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::int
  FROM bot_configs
  WHERE selected_model_id IN (p_preset_code, p_model_id)
     OR assistant_model_id IN (p_preset_code, p_model_id)
     OR admin_model_id IN (p_preset_code, p_model_id);
$$;
