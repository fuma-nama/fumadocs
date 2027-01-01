export interface TestProps {
  /**
   * The visible name.
   *
   * @default "hello"
   */
  name?: string;
  /** Whether it is enabled */
  enabled: boolean;
}

export interface SliderProps {
  /**
   * @param value The new value, e.g. -1
   * @param event The change event
   */
  onChange(value: number, event: Event): void;
}
