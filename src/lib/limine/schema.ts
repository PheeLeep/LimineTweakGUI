import type { Protocol } from "./types";

/** How a value should be edited and checked. */
export type ValueKind =
  | "boolean"
  | "number"
  | "text"
  | "path"
  | "color"
  | "color-list"
  | "size"
  | "resolution"
  | "enum";

/** Section a directive belongs to in the UI. */
export type Group =
  | "boot"
  /** How Limine behaves while booting, as opposed to how it looks. */
  | "behavior"
  | "interface"
  | "terminal"
  | "hardware"
  | "input"
  | "editor"
  | "entry"
  | "protocol";

export type DirectiveSpec = {
  key: string;

  /** Plain-language name for the form, with the key shown beside it. */
  label: string;

  /** Spellings Limine accepts for the same option, the key itself excluded. */
  aliases?: readonly string[];
  kind: ValueKind;

  /** Allowed values when `kind` is `enum`. */
  options?: readonly string[];
  default?: string;

  /** May appear more than once, such as `module_path`. */
  repeatable?: boolean;

  /** Protocols the option applies to. Absent means every protocol. */
  protocols?: readonly Protocol[];
  group: Group;
  description: string;
  
  /** Firmware or platform limitation worth showing beside the control. */
  note?: string;
};

export const PROTOCOLS: readonly { value: Protocol; label: string }[] = [
  { value: "linux", label: "Linux" },
  { value: "limine", label: "Limine" },
  { value: "multiboot1", label: "Multiboot 1" },
  { value: "multiboot2", label: "Multiboot 2" },
  { value: "efi", label: "EFI chainload" },
  { value: "efi_boot_entry", label: "EFI boot entry" },
  { value: "bios", label: "BIOS chainload" },
];

const YES_NO = ["yes", "no"] as const;

/** Options that live above the first entry. */
export const GLOBAL_DIRECTIVES: readonly DirectiveSpec[] = [
  {
    key: "timeout",
    label: "Timeout",
    kind: "text",
    default: "5",
    group: "boot",
    description:
      "Seconds before the selected entry boots. Decimals are allowed, no disables automatic boot, and 0 boots at once without showing the menu.",
  },
  {
    key: "default_entry",
    label: "Default entry",
    kind: "text",
    default: "1",
    group: "boot",
    description:
      "Entry selected on startup, either a 1-based number or a path such as OSes/Arch Linux.",
  },
  {
    key: "remember_last_entry",
    label: "Remember last entry",
    kind: "boolean",
    options: YES_NO,
    default: "no",
    group: "boot",
    description: "Preselect whatever was booted last time.",
    note: "UEFI only.",
  },
  {
    key: "graphics",
    label: "Graphical menu",
    kind: "boolean",
    options: YES_NO,
    default: "yes",
    group: "behavior",
    description: "Draw the menu in video mode. Turn it off to force text mode.",
  },
  {
    key: "quiet",
    label: "Quiet output",
    kind: "boolean",
    options: YES_NO,
    default: "no",
    group: "behavior",
    description: "Suppress output other than warnings.",
  },
  {
    key: "verbose",
    label: "Verbose output",
    kind: "boolean",
    options: YES_NO,
    default: "no",
    group: "behavior",
    description: "Print extra information while booting.",
  },
  {
    key: "wallpaper",
    label: "Wallpaper",
    kind: "path",
    repeatable: true,
    group: "interface",
    description:
      "Background image in BMP, PNG, JPEG or QOI. List several and Limine picks one at random.",
  },
  {
    key: "wallpaper_style",
    label: "Wallpaper style",
    kind: "enum",
    options: ["tiled", "centered", "stretched"],
    default: "stretched",
    group: "interface",
    description: "How the wallpaper fills the screen.",
  },
  {
    key: "backdrop",
    label: "Backdrop color",
    kind: "color",
    group: "interface",
    description: "Color behind the margins of a centered or tiled wallpaper.",
  },
  {
    key: "interface_resolution",
    label: "Menu resolution",
    kind: "resolution",
    group: "interface",
    description: "Resolution the menu runs at, as WIDTHxHEIGHT.",
  },
  {
    key: "interface_rotation",
    label: "Menu rotation",
    kind: "enum",
    options: ["0", "90", "180", "270"],
    default: "0",
    group: "interface",
    description: "Rotate the menu by this many degrees.",
  },
  {
    key: "interface_branding",
    label: "Branding text",
    kind: "text",
    group: "interface",
    description: "Text shown above the menu.",
  },
  {
    key: "interface_branding_color",
    label: "Branding color",
    aliases: ["interface_branding_colour"],
    kind: "color",
    default: "00aaaa",
    group: "interface",
    description: "Color of the branding text.",
  },
  {
    key: "interface_help_hidden",
    label: "Hide help text",
    kind: "boolean",
    options: YES_NO,
    default: "no",
    group: "interface",
    description: "Hide the key binding help under the menu.",
  },
  {
    key: "interface_help_color",
    label: "Help text color",
    aliases: ["interface_help_colour"],
    kind: "color",
    default: "00aa00",
    group: "interface",
    description: "Color of the help text.",
  },
  {
    key: "interface_help_color_bright",
    label: "Help accent color",
    aliases: ["interface_help_colour_bright"],
    kind: "color",
    group: "interface",
    description: "Accent color for the countdown digits in the help text.",
  },
  {
    key: "term_font",
    label: "Terminal font",
    kind: "path",
    group: "terminal",
    description: "Code page 437 font file for the terminal.",
  },
  {
    key: "term_font_size",
    label: "Font size",
    kind: "size",
    default: "8x16",
    group: "terminal",
    description: "Glyph size as WIDTHxHEIGHT.",
  },
  {
    key: "term_font_scale",
    label: "Font scale",
    kind: "size",
    default: "1x1",
    group: "terminal",
    description: "Scale the glyphs up, as WIDTHxHEIGHT. 8 is the maximum.",
  },
  {
    key: "term_font_spacing",
    label: "Glyph spacing",
    kind: "number",
    default: "1",
    group: "terminal",
    description: "Pixels of horizontal space between glyphs.",
  },
  {
    key: "term_palette",
    label: "Base palette",
    kind: "color-list",
    group: "terminal",
    description:
      "The 8 base colors, separated by semicolons: black, red, green, brown, blue, magenta, cyan, gray.",
  },
  {
    key: "term_palette_bright",
    label: "Bright palette",
    kind: "color-list",
    group: "terminal",
    description:
      "The 8 bright colors, separated by semicolons: dark gray, red, green, yellow, blue, magenta, cyan, white.",
  },
  {
    key: "term_background",
    label: "Terminal background",
    kind: "color",
    group: "terminal",
    description: "Terminal background as TTRRGGBB, where TT is transparency.",
  },
  {
    key: "term_foreground",
    label: "Terminal text color",
    kind: "color",
    group: "terminal",
    description: "Terminal text color.",
  },
  {
    key: "term_background_bright",
    label: "Bright background",
    kind: "color",
    group: "terminal",
    description: "Background color used for bright text.",
  },
  {
    key: "term_foreground_bright",
    label: "Bright text color",
    kind: "color",
    group: "terminal",
    description: "Bright text color.",
  },
  {
    key: "term_margin",
    label: "Terminal margin",
    kind: "number",
    group: "terminal",
    description: "Margin in pixels around the terminal.",
  },
  {
    key: "term_margin_gradient",
    label: "Margin gradient",
    kind: "number",
    group: "terminal",
    description: "Thickness in pixels of the gradient at the margin.",
  },
  {
    key: "serial",
    label: "Serial output",
    kind: "boolean",
    options: YES_NO,
    default: "no",
    group: "hardware",
    description: "Mirror input and output over the serial port.",
  },
  {
    key: "serial_baudrate",
    label: "Serial baud rate",
    kind: "number",
    default: "115200",
    group: "hardware",
    description: "Serial port speed.",
    note: "BIOS only.",
  },
  {
    key: "randomize_memory",
    label: "Randomize memory",
    aliases: ["randomise_memory"],
    kind: "boolean",
    options: YES_NO,
    default: "no",
    group: "hardware",
    description: "Fill usable memory with random data before booting.",
  },
  {
    key: "hash_mismatch_panic",
    label: "Panic on hash mismatch",
    kind: "boolean",
    options: YES_NO,
    default: "yes",
    group: "hardware",
    description: "Refuse to boot when a file does not match its hash.",
    note: "Always on under Secure Boot.",
  },
  {
    key: "measured_boot",
    label: "Measured boot",
    kind: "boolean",
    options: YES_NO,
    default: "no",
    group: "hardware",
    description: "Measure loaded files into the TPM.",
    note: "Always on under Secure Boot where a TPM 2.0 is available.",
  },
  {
    key: "firmware_logo",
    label: "Restore firmware logo",
    kind: "boolean",
    options: YES_NO,
    default: "no",
    group: "hardware",
    description: "Restore the OEM logo before handing control to the kernel.",
    note: "UEFI only.",
  },
  {
    key: "global_dtb",
    label: "Global device tree",
    kind: "path",
    group: "hardware",
    description: "Device tree blob for Limine itself and for entries that accept one.",
  },
  {
    key: "keyboard_layout",
    label: "Keyboard layout",
    kind: "enum",
    options: ["dvorak", "azerty"],
    group: "input",
    description: "Remap keystrokes. Unset defaults to US QWERTY.",
  },
  {
    key: "mouse",
    label: "Mouse support",
    kind: "boolean",
    options: YES_NO,
    default: "yes",
    group: "input",
    description: "Allow selecting entries with a pointer.",
  },
  {
    key: "editor_enabled",
    label: "Boot menu editor",
    kind: "boolean",
    options: YES_NO,
    default: "yes",
    group: "editor",
    description: "Let the boot menu open its own config editor.",
    note: "Off by default once a config hash is enrolled.",
  },
  {
    key: "editor_highlighting",
    label: "Editor highlighting",
    kind: "boolean",
    options: YES_NO,
    default: "yes",
    group: "editor",
    description: "Color the syntax inside that editor.",
  },
  {
    key: "editor_validation",
    label: "Editor validation",
    kind: "boolean",
    options: YES_NO,
    default: "yes",
    group: "editor",
    description: "Warn about errors inside that editor.",
  },
];

/** Options that live inside an entry. */
export const ENTRY_DIRECTIVES: readonly DirectiveSpec[] = [
  {
    key: "protocol",
    label: "Boot protocol",
    kind: "enum",
    options: PROTOCOLS.map((protocol) => protocol.value),
    group: "entry",
    description: "How this entry is booted.",
  },
  {
    key: "comment",
    label: "Comment",
    kind: "text",
    // Distro tools write a second comment holding metadata they read back,
    // such as machine-id and kernel-id, so repeats here are deliberate.
    repeatable: true,
    group: "entry",
    description: "Line shown under the menu while this entry is selected.",
  },
  {
    key: "cmdline",
    label: "Kernel command line",
    aliases: ["kernel_cmdline"],
    kind: "text",
    protocols: ["linux", "limine", "multiboot1", "multiboot2"],
    group: "entry",
    description: "Command line handed to the kernel.",
  },
  {
    key: "if_fw_type",
    label: "Firmware requirement",
    kind: "enum",
    options: ["BIOS", "UEFI"],
    group: "entry",
    description: "Only show the entry on this firmware.",
  },
  {
    key: "if_arch",
    label: "Architecture requirement",
    kind: "text",
    group: "entry",
    description:
      "Only show the entry on these architectures, separated by spaces: x86-64, ia-32, aarch64, riscv64, loongarch64.",
  },
  {
    key: "path",
    label: "Kernel path",
    aliases: ["kernel_path"],
    kind: "path",
    protocols: ["linux", "limine", "multiboot1", "multiboot2"],
    group: "protocol",
    description: "Where the kernel is.",
  },
  {
    key: "path",
    label: "EFI application path",
    aliases: ["image_path"],
    kind: "path",
    protocols: ["efi"],
    group: "protocol",
    description: "Where the EFI application is.",
  },
  {
    key: "module_path",
    label: "Module path",
    kind: "path",
    repeatable: true,
    protocols: ["linux", "limine", "multiboot1", "multiboot2"],
    group: "protocol",
    description: "A module to load. Under Linux this is the initramfs.",
  },
  {
    key: "module_string",
    label: "Module string",
    aliases: ["module_cmdline"],
    kind: "text",
    repeatable: true,
    protocols: ["limine", "multiboot1", "multiboot2"],
    group: "protocol",
    description: "String attached to the module_path above it.",
  },
  {
    key: "resolution",
    label: "Video mode",
    kind: "resolution",
    protocols: ["linux", "limine", "multiboot1", "multiboot2", "efi"],
    group: "protocol",
    description: "Video mode as WIDTHxHEIGHTxBPP. Leaving out BPP means 32.",
  },
  {
    key: "textmode",
    label: "Text mode",
    kind: "boolean",
    options: YES_NO,
    default: "no",
    protocols: ["linux", "multiboot1", "multiboot2"],
    group: "protocol",
    description: "Prefer text mode over a framebuffer.",
    note: "BIOS only.",
  },
  {
    key: "dtb_path",
    label: "Device tree",
    kind: "path",
    protocols: ["linux", "limine"],
    group: "protocol",
    description: "Device tree blob for this entry, overriding global_dtb.",
  },
  {
    key: "kaslr",
    label: "KASLR",
    kind: "boolean",
    options: YES_NO,
    default: "no",
    protocols: ["limine"],
    group: "protocol",
    description: "Randomize where the kernel is loaded.",
  },
  {
    key: "randomize_hhdm_base",
    label: "Randomize HHDM base",
    aliases: ["randomise_hhdm_base"],
    kind: "boolean",
    options: YES_NO,
    protocols: ["limine"],
    group: "protocol",
    description:
      "Randomize the base of the higher half direct map. On by default when KASLR is on.",
  },
  {
    key: "paging_mode",
    label: "Paging mode",
    kind: "text",
    protocols: ["limine"],
    group: "protocol",
    description:
      "Fix the paging mode: 4level or 5level on x86-64 and aarch64, sv39, sv48 or sv57 on riscv64, 4level on loongarch64.",
  },
  {
    key: "max_paging_mode",
    label: "Maximum paging mode",
    kind: "text",
    protocols: ["limine"],
    group: "protocol",
    description: "Highest paging mode the kernel will be booted with.",
  },
  {
    key: "min_paging_mode",
    label: "Minimum paging mode",
    kind: "text",
    protocols: ["limine"],
    group: "protocol",
    description: "Lowest paging mode the kernel will be booted with.",
  },
  {
    key: "entry",
    label: "Firmware entry name",
    kind: "text",
    protocols: ["efi_boot_entry"],
    group: "protocol",
    description: "Name of the firmware boot entry to chainload.",
  },
  {
    key: "drive",
    label: "Drive",
    kind: "number",
    protocols: ["bios"],
    group: "protocol",
    description: "1-based drive to chainload. Defaults to the boot drive.",
  },
  {
    key: "partition",
    label: "Partition",
    kind: "number",
    protocols: ["bios"],
    group: "protocol",
    description: "1-based partition to chainload. 0 or unset means the MBR.",
  },
  {
    key: "mbr_id",
    label: "MBR identifier",
    kind: "text",
    protocols: ["bios"],
    group: "protocol",
    description: "32-bit hex MBR identifier, which overrides drive.",
  },
  {
    key: "gpt_uuid",
    label: "GPT GUID",
    aliases: ["gpt_guid"],
    kind: "text",
    protocols: ["bios"],
    group: "protocol",
    description: "GPT GUID of the partition, which overrides drive and mbr_id.",
  },
];

/* Lookups */

function indexOf(specs: readonly DirectiveSpec[]): Map<string, DirectiveSpec> {
  const index = new Map<string, DirectiveSpec>();
  for (const spec of specs) {
    for (const key of allKeys(spec)) {
      if (!index.has(key)) index.set(key, spec);
    }
  }
  return index;
}

const GLOBAL_INDEX = indexOf(GLOBAL_DIRECTIVES);
const ENTRY_INDEX = indexOf(ENTRY_DIRECTIVES);

/** Every spelling of a directive, its canonical key first. */
export function allKeys(spec: DirectiveSpec): string[] {
  return [spec.key, ...(spec.aliases ?? [])];
}

export function findGlobalSpec(key: string): DirectiveSpec | undefined {
  return GLOBAL_INDEX.get(key);
}

/**
 * Entry directive for `key`, preferring the one that fits `protocol`.
 *
 * `path` is the reason for the preference: it means a kernel under linux and
 * limine, and an EFI application under efi.
 */
export function findEntrySpec(
  key: string,
  protocol?: Protocol,
): DirectiveSpec | undefined {
  if (protocol) {
    const specific = ENTRY_DIRECTIVES.find(
      (spec) =>
        allKeys(spec).includes(key) && (spec.protocols?.includes(protocol) ?? true),
    );
    if (specific) return specific;
  }
  return ENTRY_INDEX.get(key);
}

/** Directives worth showing for an entry on this protocol. */
export function entrySpecsFor(protocol?: Protocol): DirectiveSpec[] {
  return ENTRY_DIRECTIVES.filter(
    (spec) => !spec.protocols || (protocol ? spec.protocols.includes(protocol) : false),
  );
}

export function globalSpecsIn(group: Group): DirectiveSpec[] {
  return GLOBAL_DIRECTIVES.filter((spec) => spec.group === group);
}

export function isProtocol(value: string): value is Protocol {
  return PROTOCOLS.some((protocol) => protocol.value === value);
}
