'use strict';
/**
 * Check whether the editor is visible, enabled, and owns input focus
 * @param {object} state - Editor bridge state
 * @param {object} [options] - Focus-matching options
 * @returns {boolean} True when the editor meets the focus conditions
 */
export function isEditorFocusedState(state, options = {}) {
  const payload = state?.message?.payload
  const focus = payload?.focus
  const editor = payload?.activeEditor

  if (focus?.type !== 'editor' || editor?.ownsFocus !== true) return false
  if (focus.enabled === false || focus.visible === false || focus.showing === false) return false
  if (options.focusClassName && focus.className !== options.focusClassName) return false
  return true
}








