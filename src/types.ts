/** Absolute offsets in the measured continuous flow. */
export interface Range {
  readonly start: number
  readonly end: number
}
export type BreakStyle = Readonly<Record<string, string | number | undefined>>
export interface FlowBox extends Range {
  readonly style?: BreakStyle
  readonly atomic?: boolean
  readonly children?: readonly FlowBox[]
  /** Lines in source order, in the same coordinates as the box. */
  readonly lines?: readonly Range[]
}
export interface FlowOptions {
  readonly extent?: number
  readonly maxFragments?: number
  readonly direction?: "ltr" | "rtl"
}
export interface PageOptions extends FlowOptions {
  readonly height: number
}
export interface ColumnOptions extends FlowOptions {
  readonly width: number
  readonly count?: number
  readonly columnWidth?: number
  readonly gap?: number
  readonly height?: number
  readonly fill?: "auto" | "balance" | "balance-all"
}
export type BreakReason = "end" | "forced" | "fit" | "avoid" | "overflow" | "blank"

export interface Fragment extends Range {
  readonly reason: BreakReason
  readonly blank?: boolean
}
export interface Column extends Fragment {
  readonly x: number
}
export interface ColumnGeometry {
  readonly count: number
  readonly width: number
  readonly gap: number
}
export interface ColumnPlan extends ColumnGeometry {
  readonly height: number
  readonly fragments: readonly Column[]
}
