/** Local-only row guards/callbacks. Never serialize these functions to Host. */
export interface ListPathPickerRequest {
  elementIndex: number
  listLength: number
  isCurrent(): boolean
  apply(path: string): void
}
