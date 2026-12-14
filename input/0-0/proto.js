// @id 5PR5yV8c4UrERLg8D161cu
export function main({argStr, child}) {
  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)
  let funName = _.first(_.split(child, /\s+/))

  function startCase() {
    if (lastExpression) {
      lastExpression = _.upperFirst(lastExpression)
    }
  }

  switch (child) {
    // region proto 语法 -----------------------------------------------
    case 'demo':
      // >>> .*\.proto
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        syntax = "proto3";
        option go_package = ".;proto";

        service Greeter{
          rpc SayHello(HelloRequest) returns (HelloReply);
        }

        message HelloRequest{
          string name = 1;
        }

        message HelloReply{
          string message = 1;
        }
      `)
      break
    case 'demo stream 流':
      // @i18n streamDemo
      // >>> .*\.proto
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        syntax = "proto3";
        option go_package = ".;proto";

        service Greeter{
          rpc GetStream(StreamReq) returns (stream StreamRes); // ${f.t("服务端流")}
          rpc PutStream(stream StreamReq) returns (StreamRes); // ${f.t("服务端流")}
          rpc AllStream(stream StreamReq) returns (stream StreamRes); // ${f.t("双向流")}
        }

        message StreamReq{
          string data = 1;
        }

        message StreamRes{
          string data = 1;
        }
      `)
      break
    case 'message':
      // >>> .*\.proto
      startCase()
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        message ${lastExpression || '[[name]]'}{
          [[ string name = 1; ]]
        }
      `)
      break
    case 'empty':
      // >>> .*\.proto
      startCase()
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        google.protobuf.Empty
      `)

      _.delay(() => {
        // language=HTML
        f.input.script(`
          ctrl Home
          ctrl enter
        `)

        _.delay(() => {
          // language=HTML
          f.inputCode(`
            import "google/protobuf/empty.proto";
          `)
        }, 500)
      }, 500)
      break
    case 'timestamp 时间戳':
      // >>> .*\.proto
      startCase()
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        google.protobuf.Timestamp
      `)

      _.delay(() => {
        // language=HTML
        f.input.script(`
          ctrl Home
          ctrl enter
        `)

        _.delay(() => {
          // language=HTML
          f.inputCode(`
            import "google/protobuf/timestamp.proto";
          `)
        }, 500)
      }, 500)
      break
    case 'service 服务':
      // >>> .*\.proto
      startCase()
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        service ${lastExpression || '[[name]]'}{
          [[ rpc SayHello(HelloRequest) returns (HelloReply); ]]
        }
      `)
      break
    case 'rpc':
      startCase()
      // >>> .*\.proto
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        rpc ${lastExpression||f.n1} (${f.n2}) returns (${f.n3});
      `)
      break
    // endregion

    case 'toProto':
      // >>> py
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.SerializeToString()
      `)
      break
      break
    case 'fromProto 解析 proto':
      // >>> py
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.ParseFromString(${f.end})
      `)
      break


    // region 实现服务 -------------------------------------------------
    case '实现服务 service':
      // @i18n implementService
      startCase()
      // >>> py
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        class [[(Servicer)]](proto.[[hello_pb2_grpc.GreeterServicer]]):
          def ${lastExpression||'[[SayHello]]'}(self, request, context):
            return proto.[[hello_pb2.HelloReply]]([[message=f"${f.t("你好")}, {request.name}]]")
      `)

      break
    case '实现服务 service 异步':
      // @i18n implementAsyncService
      startCase()
      // >>> py
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        class [[(Servicer)]](proto.[[hello_pb2_grpc.GreeterServicer]]):
          async def ${lastExpression||'[[SayHello]]'}(self, request, context):
            return proto.[[hello_pb2.HelloReply]]([[message=f"${f.t("你好")}, {request.name}]]")
      `)

      break
    case '实现服务 service ':
      // @i18n implementService
      // >>> go
      startCase()
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        type Server struct {}

        func (m *Server) ${lastExpression||'[[SayHello]]'}(ctx context.Context, request *proto.[[HelloRequest]]) (*proto.[[HelloReply]], error) {
          return &proto.[[HelloReply{Message: "Hello " + request.Name}]], nil
        }
      `)
      break
    case '实现服务端流 service ':
      // >>> go
      startCase()
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        type Server struct {}

        func (m *Server) ${lastExpression||'[[GetStream]]'}(req *proto.[[StreamReq]], res proto.[[StreamGreeter_GetStreamServer]]) error {
          i := 0
          for {
            i++
            _ = res.Send(&proto.[[StreamRes]])
            time.Sleep(1 * time.Second)
            if i>2 { break }
          }
          return nil
        }
      `)
      break
    case '实现客户端流 service ':
      // >>> go
      startCase()
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        type Server struct {}

        func (m *Server) ${lastExpression||'[[PutStream]]'}(reqStream proto.[[StreamGreeter_PutStreamServer]]) error {
          for {
            data, err := reqStream.Recv()
            if err != nil {
              fmt.Println(err)
              break
            }

            fmt.Println(data)
          }
          return nil
        }
      `)
      break
    case '实现双向流 service ':
      // >>> go
      startCase()
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        type Server struct {}
        var wg sync.WaitGroup

        func (m *Server) ${lastExpression||'[[AllStream]]'}(allStream proto.[[StreamGreeter_AllStreamServer]]) error {
          wg.Add(2)
          go func() {
            defer wg.Done()
            for {
              recv, _ := allStream.Recv()
              fmt.Println("${f.t("收到客户端消息")}: " + recv.Data)
            }
          }()
          go func() {
            defer wg.Done()
            for {
              _ = allStream.Send(&proto.[[StreamRes]])
              time.Sleep(1 * time.Second)
            }
          }()
          wg.Wait()
          return nil
        }
      `)
      break
    // endregion


    // region 启动服务 -------------------------------------------------

    case '启动服务':
      // @i18n startService
      // >>> py
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        server = grpc.server(concurrent.futures.ThreadPoolExecutor(max_workers=10))
        proto.[[grpc]].[[add_GreeterServicer_to_server]]([[Servicer]](), server)
        server.add_insecure_port('0.0.0.0:[[(50051)]]')
        server.start()
        server.wait_for_termination()
      `)
      break
    case '启动服务 异步':
      // @i18n startAsyncService
      // >>> py
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        async def serve():
          server = grpc.aio.server()
          proto.[[hello_pb2_grpc]].a[[dd_GreeterServicer_to_server]]([[Greeter]](), server)
          listen_addr = '0.0.0.0:[[50051]]'
          server.add_insecure_port(listen_addr)
          await server.start()
          await server.wait_for_termination()
      `)
      break
    case '启动服务 ':
      // @i18n startService
      // >>> go
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        g := grpc.NewServer()
        proto.[[RegisterGreeterServer]](g, &[[(Server)]]{})
        listen, err := net.Listen("tcp", "0.0.0.0:[[8088]]")
        if err != nil {
          fmt.Println("failed to listen: "+err.Error())
        }
        err = g.Serve(listen)
        if err != nil {
          fmt.Println("failed to start grpc: "+err.Error())
        }
      `)
      break
    // endregion


    // region 调用服务 -------------------------------------------------
    case '调用服务':
      // @i18n callService
      // >>> py
      f.inputCode(surplusNoLastExpression + `
        with grpc.insecure_channel("[[localhost:50051]]") as channel:
          stub = proto.[[hello_pb2_grpc.GreeterStub]](channel)
          rsp = stub.[[SayHello(proto.hello_pb2.HelloRequest(name='bear'))]]
      `)
      break
    case '调用服务 异步':
      // @i18n callAsyncService
      // >>> py
      f.inputCode(surplusNoLastExpression + `
        async def request():
          async with grpc.aio.insecure_channel("localhost:[[50051]]") as channel:
            stub = proto.[[hello_pb2_grpc]].[[GreeterStub]](channel)
            res = await stub.[[SayHello]](proto.[[hello_pb2]].[[HelloRequest]](name='bear'))
            print(res.message)
      `)
      break
    case '调用服务 ':
      // @i18n callService
      // >>> go
      f.inputCode(surplusNoLastExpression + `
        conn, err := grpc.Dial("localhost:[[8088]]", grpc.WithInsecure())
        if err != nil {
          fmt.Println(err.Error())
        }
        defer conn.Close()
        client := proto.NewGreeterClient(conn)
        rsp, err := client.[[SayHello]](context.Background(), &proto.[[HelloRequest{Name: "bear"}]])
        if err != nil {
          fmt.Println(err.Error())
        }
        [[fmt.Println(rsp.Message)]]
      `)
      break
    case '调用服务端流 ':
      // >>> go
      f.inputCode(surplusNoLastExpression + `
        conn, err := grpc.Dial("localhost:[[8088]]", grpc.WithInsecure())
        if err != nil {
          fmt.Println(err.Error())
        }
        defer conn.Close()
        client := proto.[[NewStreamGreeterClient]](conn)

        res, err := client.[[GetStream]](context.Background(), &proto.[[StreamReq]])

        for {
          data, err := res.Recv()
          if err != nil {
            fmt.Println(err)
            break
          }

          fmt.Println(data)
        }
      `)
      break
    case '调用客户端流 ':
      // >>> go
      f.inputCode(surplusNoLastExpression + `
        conn, err := grpc.Dial("localhost:[[8088]]", grpc.WithInsecure())
        if err != nil {
          fmt.Println(err.Error())
        }
        client := proto.[[NewStreamGreeterClient]](conn)

        putStream, _ := client.[[PutStream]](context.Background())
        i := 0
        for {
          i++
          _ = putStream.Send(&proto.[[StreamReq]])
          time.Sleep(1 * time.Second)
          if i > 2 {
            break
          }
        }
      `)
      break
    case '调用双向流 ':
      // >>> go
      f.inputCode(surplusNoLastExpression + `
        conn, err := grpc.Dial("localhost:[[8088]]", grpc.WithInsecure())
        if err != nil {
          fmt.Println(err.Error())
        }
        client := proto.[[NewStreamGreeterClient]](conn)

        allStream, _ := client.[[AllStream]](context.Background())
        wg.Add(2)
        go func() {
          defer wg.Done()
          for {
            recv, _ := allStream.Recv()
            fmt.Println("${f.t("收到服务端消息")}: " + recv.Data)
          }
        }()
        go func() {
          defer wg.Done()
          for {
            _ = allStream.Send(&proto.[[StreamReq{Data: fmt.Sprintf("${f.t("我是客户器")}")}]])
            time.Sleep(1 * time.Second)
          }
        }()
        wg.Wait()
      `)
      break
    // endregion

    // region metadata -------------------------------------------------
    case '发送 metadata':
      // @i18n sendMetadata
      // >>> go
      f.inputCode(surplusNoLastExpression + `
        md := metadata.New(map[string]string{
          [["name": "bear",]]
        })
        ctx := metadata.NewOutgoingContext(context.Background(), md)
      `)
      break
    case '接收 获取 metadata':
      // @i18n receiveMetadata
      // >>> go
      f.inputCode(surplusNoLastExpression + `
        md, ok := metadata.FromIncomingContext(${lastExpression||'[[(ctx)]]'})
        if !ok {
          ${f.end}
        }
      `)
      break
    case '新建 发送 metadata ':
      // >>> py
      f.inputCode(surplusNoLastExpression + `
        res, call = stub.SayHello.with_call(
          proto.hello_pb2.HelloRequest(name='bear', id=[1, 2, 3]),
          metadata=(
            ("name", "Bear"),
          )
        )
      `)
      break
    case '接收 获取 metadata ':
      // @i18n receiveMetadata
      // >>> py
      f.inputCode(surplusNoLastExpression + `
        for key, value in context.invocation_metadata():
          [[print(f"{key}: {value}")]]
      `)
      break
    // endregion

    // region 拦截器 ---------------------------------------------------

    case '拦截器':
      // @i18n serverInterceptor
      // >>> go
      f.inputCode(surplusNoLastExpression + `
        option := grpc.UnaryInterceptor(func(ctx context.Context, req interface{}, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (resp interface{}, err error) {
          [[fmt.Println("${f.t("接收到了一个新请求")}")]]
          res, err := handler(ctx, req)
          [[fmt.Println("${f.t("请求完成")}")]]
          return res, err
        })
        [[(g := grpc.NewServer(option))]]
      `)
      break

    case '拦截器 ':
      // @i18n serverInterceptor
      // >>> py
      startCase()
      f.inputCode(surplusNoLastExpression + `
        class ${lastExpression||'[[LogIntercepter]]'}(grpc.ServerInterceptor):
          def intercept_service(self, continuation, handler_call_details):
            [[print('${f.t("请求开始")}')]]
            rsp = continuation(handler_call_details)
            [[print('${f.t("请求结束")}')]]
            return rsp

        [[(server = grpc.server(concurrent.futures.ThreadPoolExecutor(max_workers=10), interceptors=(${lastExpression||'LogIntercepter'}(),)))]]
      `)
      break

    case '拦截器 流':
      // @i18n serverStreamInterceptor
      // >>> go
      f.inputCode(surplusNoLastExpression + `
        opt := grpc.StreamInterceptor(func(srv interface{}, ss grpc.ServerStream, info *grpc.StreamServerInfo, handler grpc.StreamHandler) error {
          [[fmt.Println("${f.t("接收到了一个新请求")}")]]
          err := handler(srv, ss)
          [[fmt.Println("${f.t("请求完成")}")]]
          return err
        })
        [[(g := grpc.NewServer(opt))]]
      `)
      break


    case '拦截器 客户端':
      // @i18n clientInterceptor
      // >>> go
      f.inputCode(surplusNoLastExpression + `
        opt := grpc.WithUnaryInterceptor(func(ctx context.Context, method string, req, reply interface{}, cc *grpc.ClientConn, invoker grpc.UnaryInvoker, opts ...grpc.CallOption) error {
          [[print("${f.t("开始")}")]]
          err := invoker(ctx, method, req, reply, cc, opts...)
          [[fmt.Println("${f.t("结束")}")]]
          return err
        })
        [[(conn, err := grpc.Dial("localhost:8088", grpc.WithInsecure(), opt))]]
      `)
      break

    case '拦截器 客户端 ':
      // @i18n clientInterceptor
      // >>> py
      f.inputCode(surplusNoLastExpression + `
        class ${lastExpression||'RequestInterceptor'}(grpc.UnaryUnaryClientInterceptor):
          def intercept_unary_unary(self, continuation, client_call_details, request):
            [[print('${f.t("开始")}')]]
            rsp = continuation(client_call_details, request)
            [[ff]]
            return rsp


        with grpc.insecure_channel("localhost:50051") as channel:
          channel = grpc.intercept_channel(channel, ${lastExpression||'RequestInterceptor'}())
      `)
      break
    case '拦截器 流 客户端':
      // @i18n clientStreamInterceptor
      // >>> go
      f.inputCode(surplusNoLastExpression + `
        opt := grpc.WithStreamInterceptor(func(ctx context.Context, desc *grpc.StreamDesc, cc *grpc.ClientConn, method string, streamer grpc.Streamer, opts ...grpc.CallOption) (grpc.ClientStream, error) {
          [[fmt.Println("${f.t("开始")}")]]
          stream, err2 := streamer(ctx, desc, cc, method, opts...)
          [[fmt.Println("${f.t("结束")}")]]
          return stream, err2
        })

        [[(conn, err := grpc.Dial("localhost:8088", grpc.WithInsecure(), opt))]]
      `)
      break
    // endregion


    // region 错误 -----------------------------------------------------
    case '发送 错误':
      // @i18n sendError
      // >>> py
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression||'[[(context)]]'}.set_code(grpc.StatusCode.[[(NOT_FOUND)]])
        ${lastExpression||'[[(context)]]'}.set_details('[[(${f.t("记录不存在")})]]')
      `)
      break
    case '接收 获取 错误':
      // @i18n receiveError
      // >>> py
      f.inputCode(surplusNoLastExpression + `
        try:
          [[res, call = stub.SayHello]]
        except grpc.RpcError as e:
          print(f"code: {e.code().name}, detail: {e.details()}")
      `)
      break
    case '发送 错误 ':
      // @i18n sendError
      // >>> go
      f.inputCode(argStr + `
        status.Error(codes.[[(NotFound)]], "[[(${f.t("记录未找到")})]]")
      `)
      break
    case '接收 获取 错误 ':
      // @i18n receiveError
      // >>> go
      f.inputCode(surplusNoLastExpression + `
        st, ok := status.FromError(${lastExpression||'[[(err)]]'})
        if ok {
          fmt.Println(st.Code())
          fmt.Println(st.Message())
        }
      `)
      break
    // endregion

    // region 超时 -----------------------------------------------------
    case 'timeout 超时':
      // >>> py
      f.inputCode(surplusNoLastExpression + `
        timeout=[[(3)]],)
      `)
      break
    case '超时 ':
      // >>> go
      f.inputCode(surplusNoLastExpression + `
        ctx, _ := context.WithTimeout(context.Background(), time.Second * [[(3)]])
      `)
      break
    // endregion


    // region 健康检察 -------------------------------------------------

    case '注册健康检察':
      // >>> py
      f.inputCode(surplusNoLastExpression + `
        from common.grpc_health.v1 import health_pb2_grpc, health
        health_pb2_grpc.add_HealthServicer_to_server(health.HealthServicer(), [[server]])
      `)
      break
    // endregion

    default:
      break
  }
}



