import grpc from '@grpc/grpc-js'
import protoLoader from '@grpc/proto-loader'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import f from './f.js'
import {requireOpenService} from './open-service-auth.js'
import {fastEndpoints} from './test-endpoints.js'
import {bindGrpcFixed, setServiceEndpoint} from './service-endpoints.js'
import {publishServiceEndpoints} from './node-resume.js'
import {parseStrictJson} from './config-web/http.js'
import {readEditorServiceStatus} from './editor-service-status.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const protoPath = path.join(__dirname, '../proto/js.proto')
const packageDefinition = protoLoader.loadSync(protoPath, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
})
const Js = grpc.loadPackageDefinition(packageDefinition).fastGrpc.Js

let server
let serverReady

const diagnosticOperations = new Set(["open", "prepareBindings", "queryExecution", "themeChanged", "fileChanged", "notifyCommitted", "developmentStatus", "developmentValidationRestored", "classifyCredentialNamespace"]);
const diagnosticErrorCodes = new Set(["PACKAGE_RELOAD_FAILED", "PACKAGE_LIFECYCLE_UNMANAGED", "PACKAGE_INSTALL_BUSY", "REVISION_CONFLICT", "IDENTITY_CONFLICT", "HOST_SESSION_EXPIRED", "PRODUCTION_BRIDGE_UNAVAILABLE", "CONFIGURATION_NOT_READY", "EDITOR_UNAVAILABLE", "COMMIT_OUTCOME_UNKNOWN", "CONFIGURATION_UNAVAILABLE", "IDENTITY_INVALID", "INVALID_OPERATION", "INVALID_FIELD", "CRON_INVALID", "HOST_RESPONSE_INVALID", "PROTECTED_CONFIG_INVALID"]);
const identityErrorCodes = new Set(['IDENTITY_SCAN_INCOMPLETE', 'TRUST_ROOT_CHANGED', 'TRUST_INVENTORY_CHANGED', 'TRUST_SOURCE_CHANGED', 'TRUST_OLD_LOCATION_PRESENT', 'TRUST_IDENTITY_CHANGED', 'TRUST_IDENTITY_METADATA_CONFLICT', 'TRUST_RECOVERY_REQUIRED', 'TRUST_OUTCOME_UNKNOWN', 'IDENTITY_REPAIR_BARRIER_PENDING']);

export function startJsGrpcServer({configurationRuntime, serviceStatus = readEditorServiceStatus} = {}) {
  if(server) return serverReady

  const handlers = {
    // The common wrapper below enforces the current Node/host transport token.
    // No message-bus or HTTP route is allowed to mint a browser capability.
    async ConfigRuntime(call, callback) {
        let diagnosticOperation = 'unclassified';
      if(typeof call.request.data !== 'string' || Buffer.byteLength(call.request.data) > 2 * 1024 * 1024) {
        callback(null, {ok: false, data: JSON.stringify({protocol: 1, ok: false, error: {code: 'PRODUCTION_BRIDGE_UNAVAILABLE'}})})
        return
      }
      try {
        const diagnosticPayload = parseStrictJson(call.request.data);
        if(diagnosticPayload?.operation === 'localServiceStatus') {
          if(diagnosticPayload.protocol !== 1 || Object.keys(diagnosticPayload).length !== 2) throw new Error('Invalid service status request')
          const data = JSON.stringify(await serviceStatus(f))
          if(Buffer.byteLength(data) > 8192) throw new Error('Service status response limit')
          callback(null, {ok: true, data})
          return
        }
        if(typeof configurationRuntime !== 'function') {
          callback(null, {ok: false, data: JSON.stringify({protocol: 1, ok: false, error: {code: 'PRODUCTION_BRIDGE_UNAVAILABLE'}})})
          return
        }
        diagnosticOperation = diagnosticOperations.has(diagnosticPayload?.operation) ? diagnosticPayload.operation : 'unclassified';
        const result = await configurationRuntime(diagnosticPayload);
        const data = JSON.stringify(result)
        if(Buffer.byteLength(data) > 8 * 1024 * 1024) throw new Error('Configuration response limit')
        callback(null, {ok: true, data})
      } catch(error) {
        // Error messages and payloads can contain source or capability data.
        try {
          if(error?.code !== 'HOST_SESSION_EXPIRED') console.warn('CONFIG-RUNTIME-REJECT operation=' + diagnosticOperation + ';code=' + (diagnosticErrorCodes.has(error?.code) || identityErrorCodes.has(error?.code) ? error.code : 'UNCLASSIFIED'));
        } catch { /* Diagnostics must not change the rejection response. */ }
        const safe = new Set(['PACKAGE_RELOAD_FAILED', 'PACKAGE_LIFECYCLE_UNMANAGED', 'PACKAGE_INSTALL_BUSY', 'REVISION_CONFLICT', 'IDENTITY_CONFLICT', 'IDENTITY_INVALID', 'NOT_FOUND', 'HOST_SESSION_EXPIRED', 'PRODUCTION_BRIDGE_UNAVAILABLE', 'CONFIGURATION_NOT_READY', 'HOST_RESPONSE_INVALID', 'EDITOR_UNAVAILABLE', 'COMMIT_OUTCOME_UNKNOWN'])
        callback(null, {ok: false, data: JSON.stringify({protocol: 1, ok: false, error: {code: safe.has(error?.code) || identityErrorCodes.has(error?.code) ? error.code : 'CONFIGURATION_UNAVAILABLE'}})})
      }
    },
    async BeginInputUndo(call, callback) {
      try {
        const result = await f.editorBridge?.beginInputUndo?.()
        const token = result?.success === true ? result.data?.token : null
        callback(null, typeof token === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)
          ? {ok: true, data: token}
          : {ok: false})
      } catch {
        callback(null, {ok: false})
      }
    },
    async UndoInput(call, callback) {
      try {
        const deadline = Date.now() + 5000
        while(f.pendingInputCommands?.size) {
          if(Date.now() >= deadline) {
            callback(null, {ok: false})
            return
          }
          await new Promise(resolve => setTimeout(resolve, 10))
        }
        const result = await f.editorBridge?.undoInput?.(call.request.data)
        callback(null, {ok: result?.success === true && result.data?.handled === true})
      } catch {
        callback(null, {ok: false})
      }
    },
    async GetSelectedText(call, callback) {
      try {
        const selectedText = await f.editorBridge?.getCurrentSelectedText?.()
        if(selectedText === null || selectedText === undefined) {
          callback(null, {ok: false})
          return
        }

        if(selectedText === '' && call.request.data !== 'selectionOnly') {
          const currentLine = await f.editorBridge?.getCurrentLineContent?.()
          if(currentLine !== null && currentLine !== undefined) {
            callback(null, {ok: true, data: currentLine + '\n'})
            return
          }
        }

        callback(null, {ok: true, data: selectedText})
      } catch(e) {
        callback(null, {ok: false})
      }
    },
    async GetCurrentLineContent(call, callback) {
      try {
        const data = await f.editorBridge?.getCurrentLineContent?.()
        callback(null, data === null || data === undefined
          ? {ok: false}
          : {ok: true, data})
      } catch(e) {
        callback(null, {ok: false})
      }
    },
    async IsEditorFocused(call, callback) {
      try {
        const focused = await f.editorBridge?.isEditorFocused?.()
        callback(null, focused === true || focused === false
          ? {ok: true, data: String(focused)}
          : {ok: false})
      } catch(e) {
        callback(null, {ok: false})
      }
    },
    async Input(call, callback) {
      try {
        if(await f.editorBridge?.isEditorFocused?.() !== true) {
          callback(null, {ok: false})
          return
        }
        const result = await f.editorBridge?.input?.(call.request.data)
        callback(null, {ok: result?.success === true})
      } catch(e) {
        callback(null, {ok: false})
      }
    },
    async Find(call, callback) {
      try {
        const result = await f.editorBridge?.find?.(call.request.data, {
          caseSensitive: true, select: true, handledNotFound: true,
        })
        
        callback(null, {ok: result?.success === true || result?.handled === true})
      } catch(e) {
        callback(null, {ok: false})
      }
    },
    async DeleteSelection(call, callback) {
      try {
        const result = await f.editorBridge?.deleteSelection?.(call.request.data)
        callback(null, {ok: result?.success === true})
      } catch(e) {
        callback(null, {ok: false})
      }
    },
    async CtrlW(call, callback) {
      try {
        const result = await f.editorBridge?.ctrlW?.()
        callback(null, {ok: result?.success === true})
      } catch(e) {
        callback(null, {ok: false})
      }
    },
    async CtrlShiftW(call, callback) {
      try {
        const result = await f.editorBridge?.ctrlShiftW?.()
        callback(null, {ok: result?.success === true})
      } catch(e) {
        callback(null, {ok: false})
      }
    },
    async ShiftHome(call, callback) {
      try {
        const result = await f.editorBridge?.shiftHome?.()
        callback(null, {ok: result?.success === true})
      } catch(e) {
        callback(null, {ok: false})
      }
    },
    async MoveUpIfLastLine(call, callback) {
      try {
        const result = await f.editorBridge?.moveUpIfLastLine?.()
        callback(null, {ok: result?.success === true && result?.data?.handled === true})
      } catch(e) {
        callback(null, {ok: false})
      }
    },
  }
  serverReady = bindGrpcFixed(() => {
    server = new grpc.Server({'grpc.max_receive_message_length': 16 * 1024 * 1024, 'grpc.max_send_message_length': 16 * 1024 * 1024})
    server.addService(Js.service, Object.fromEntries(Object.entries(handlers).map(([name, handler]) => [name,
      (call, callback) => {
        if(requireOpenService(call, callback)) handler(call, callback)
      },
    ])))
    return server
  }, fastEndpoints.NODE, grpc.ServerCredentials.createInsecure())
    .then(async port => { setServiceEndpoint('NODE', port); await publishServiceEndpoints() })
    .catch(error => {
      server.forceShutdown()
      setServiceEndpoint('NODE', 0)
      server = null
      throw error
    })
  return serverReady
}
