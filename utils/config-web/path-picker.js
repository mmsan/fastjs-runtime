/** Schema-bound picker targets. Browser input never supplies a path, kind or command. */
import {invariant} from './errors.js'
import {YAML_LIMITS} from './yaml.js'
const own = (value,key) => Object.prototype.hasOwnProperty.call(value,key)
export function validatePathPickerTarget(service,id,key,target = {}) {
  invariant(target && typeof target==='object' && !Array.isArray(target) && Object.keys(target).every(key=>['revision','elementIndex','listLength'].includes(key)), 'INVALID_FIELD', 'Invalid path-picker target.')
  const draft=service.unidentified?.has(id)
  const feature=draft?service.unidentified.validate(id):service.feature(id),field=feature.fields.find(field=>field.key===key)
  invariant(!feature.conflict && field, 'INVALID_FIELD', 'Choose a declared file or directory field.')
  const listKind=field.type==='yaml' ? /^list<(file|dir)>$/.exec(field.declaredType || '')?.[1] : undefined
  if(listKind) {
    invariant(typeof target.revision==='string' && target.revision.length<=128, 'REVISION_REQUIRED', 'A current revision is required.',409)
    invariant((draft?service.details(id).revision:service.revision(feature,service.repository.read(id)))===target.revision, 'REVISION_CONFLICT', 'Configuration changed. Reload before choosing a path.',409)
    // Length describes the unsaved browser draft, not storage. An equal index means
    // the single append placeholder. Reserve one YAML node for the list itself.
    invariant(Number.isSafeInteger(target.listLength) && target.listLength>=0 && target.listLength<YAML_LIMITS.nodes && Number.isSafeInteger(target.elementIndex) && target.elementIndex>=0 && target.elementIndex<=target.listLength && target.elementIndex<YAML_LIMITS.nodes-1, 'INVALID_FIELD', 'Choose an existing list item or its append placeholder.')
    return listKind
  }
  invariant(['file','dir'].includes(field.type) && !['revision','elementIndex','listLength'].some(key=>own(target,key)), 'INVALID_FIELD', 'Choose a declared file or directory field.')
  return field.type
}
