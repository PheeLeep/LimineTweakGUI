import { call } from "./ipc";

export type Enrollment = {
  /** This system pins the config's hash inside the bootloader. */
  enabled: boolean;
  /** File the setting was read from. */
  source: string | null;
  /** Helper that can redo the enrollment after a save. */
  helper: string | null;

  /** The loader a fallback is checked against, when this system ships one. */
  fallbackReference: string | null;
};

/**
 * Whether an edit made here would leave the bootloader's enrolled hash stale.
 *
 * Limine checks the config against that hash at boot, so on a system that
 * enrolls one, saving without re-enrolling leaves a config the bootloader
 * will reject unless `hash_mismatch_panic` is off.
 */
export function inspectEnrollment(): Promise<Enrollment> {
  return call<Enrollment>("inspect_enrollment");
}

/** Run the distro's own helper to enroll the saved config's hash. */
export function reenrollConfig(): Promise<void> {
  return call<void>("reenroll_config");
}
