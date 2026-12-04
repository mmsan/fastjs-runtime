import { fileURLToPath as __fileURLToPath } from 'node:url';
import { dirname as __pathDirname } from 'node:path';
import * as path from "path";
import grpc from "@grpc/grpc-js";
import protoLoader from "@grpc/proto-loader";
const __filename = __fileURLToPath(import.meta.url);
const __dirname = __pathDirname(__filename);



const PROTO_PATH = path.join(__dirname, 'exe.proto')
const packageDefinition = protoLoader.loadSync(PROTO_PATH,
  {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true
  })
const protoDescriptor = grpc.loadPackageDefinition(packageDefinition)

const fastGrpcExe = protoDescriptor.fastGrpc
export default fastGrpcExe;



