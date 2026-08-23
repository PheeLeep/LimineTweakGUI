import { useEffect, useState } from "react";
import {
  readWindowStyle,
  subscribeWindowStyle,
  type WindowStyle,
} from "./preferences";

/** The titlebar convention the navbar should draw right now. */
export function useWindowStyle(): WindowStyle {
  const [style, setStyle] = useState<WindowStyle>(readWindowStyle);
  useEffect(() => subscribeWindowStyle(setStyle), []);
  return style;
}
