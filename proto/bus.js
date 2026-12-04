import {fileURLToPath} from 'node:url'
import {dirname, join} from 'node:path'
import grpc from "@grpc/grpc-js";
import protoLoader from "@grpc/proto-loader";



const __dirname = dirname(fileURLToPath(import.meta.url))

const definition = protoLoader.loadSync(join(__dirname, 'bus.proto'), {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
})

export const busGrpc = grpc.loadPackageDefinition(definition).fastGrpc
export {grpc}
