import { call } from "./ipc";
import { parsePath } from "./limine";

export type ImageIndex = {
  root: string;
  paths: string[];
  /** Root was needed to read the listing, so a prompt was shown. */
  escalated: boolean;
};

/** Every image on the boot partition, for the wallpaper picker. */
export function indexImages(root: string): Promise<ImageIndex> {
  return call<ImageIndex>("index_images", { root });
}

/** One image as a data URI the window can show directly. */
export function readImage(path: string): Promise<string> {
  return call<string>("read_image", { path });
}

/** The directory the config sits in, which is what `boot():` refers to. */
export function espRootOf(configPath: string | null): string {
  if (!configPath) return "/boot";

  const cut = configPath.lastIndexOf("/");
  return cut > 0 ? configPath.slice(0, cut) : "/boot";
}

/**
 * Turn a Limine path into one this machine can read.
 *
 * Only `boot()` and a bare path resolve, because they are the ones that mean
 * the partition the config was loaded from. A path naming another disk is
 * left alone: guessing where it is mounted would be worse than not showing it.
 */
export function resolveOnEsp(value: string, espRoot: string): string | null {
  const parts = parsePath(value);
  if (parts.resource !== "" && parts.resource.toLowerCase() !== "boot") return null;
  if (parts.argument !== "") return null;

  const path = parts.path.startsWith("/") ? parts.path : `/${parts.path}`;
  return `${espRoot}${path}`;
}
