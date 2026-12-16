import { createClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";
import { configureSupabase, getSupabase, requireSupabase } from "./supabase";

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn(() => ({ auth: {} })) }));

it("accepts runtime configuration after an early import and creates only one client", () => {
  expect(getSupabase()).toBeNull();
  const config = { supabaseUrl: " https://example.test ", supabasePublishableKey: " test-key " };
  configureSupabase(config);
  configureSupabase(config);
  expect(createClient).toHaveBeenCalledTimes(1);
  expect(createClient).toHaveBeenCalledWith("https://example.test", "test-key", expect.any(Object));
  expect(requireSupabase()).toBe(getSupabase());
});
