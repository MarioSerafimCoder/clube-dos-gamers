import { test, expect } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";

test("scanner contínuo confirma duas carteirinhas sem reenviar o QR anterior", async ({page,browser,baseURL},testInfo)=>{
  const origin=new URL(baseURL!).origin;
  const password="senha-local-e2e-123456!";
  const headers={Origin:origin};
  const register=async (request: typeof page.request,email:string,name:string)=>{
    const response=await request.post("/api/register",{headers,data:{email,name,password}});
    expect(response.ok()).toBe(true);
  };
  await register(page.request,"meeting-scanner@example.test","Admin Recepção");
  const visitors=await Promise.all([browser.newContext({baseURL}),browser.newContext({baseURL})]);
  let meetingId: number | undefined;
  try {
    const names=["Joana Recepção","Lucas Recepção"];
    const cards=[];
    for(const [index,context] of visitors.entries()){
      await register(context.request,"recepcao-"+index+"@example.test",names[index]);
      const response=await context.request.get("/api/credential/qr");
      expect(response.ok()).toBe(true);
      const {qr}=await response.json();
      cards.push(renderToStaticMarkup(createElement(QRCodeSVG,{value:qr,size:480,marginSize:4,level:"M"})).replace("<svg ","<svg xmlns=\"http://www.w3.org/2000/svg\" "));
    }
    const created=await page.request.post("/api/meetings",{headers,data:{title:"Recepção contínua",starts:Math.floor(Date.now()/1000),location:"Sede",address:"Fortaleza",description:""}});
    expect(created.ok()).toBe(true);
    const {id}=await created.json();
    meetingId=id;
    const started=await page.request.put("/api/admin/meetings/"+id+"/phase",{headers,data:{phase:"in_progress",reason:"Teste de recepção"}});
    expect(started.ok()).toBe(true);
    await page.goto("/#/encontro/"+id);
    const simulated=await page.evaluate(async sources=>{
      if(!navigator.mediaDevices || !HTMLCanvasElement.prototype.captureStream)return false;
      const images=await Promise.all(sources.map(async source=>{
        const image=new Image();
        image.src="data:image/svg+xml,"+encodeURIComponent(source);
        await image.decode();
        return image;
      }));
      let index=0;
      const simulation={starts:0,next:()=>{index=1;}};
      Object.assign(window,{meetingCameraTest:simulation});
      Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:async()=>{
        simulation.starts++;
        const canvas=document.createElement("canvas");
        canvas.width=canvas.height=480;
        const context=canvas.getContext("2d")!;
        context.drawImage(images[index],0,0,480,480);
        const stream=canvas.captureStream(5);
        const timer=setInterval(()=>stream.active?context.drawImage(images[index],0,0,480,480):clearInterval(timer),120);
        return stream;
      }});
      return true;
    },cards);
    test.skip(!simulated,"O motor sem câmera de Canvas é coberto pela contingência manual do encontro.");
    let previews=0;
    page.on("request",request=>{
      if(new URL(request.url()).pathname==="/api/admin/credential")previews++;
    });
    await page.getByRole("button",{name:"Ler QR da carteirinha"}).click();
    const dialog=page.getByRole("dialog",{name:"Check-in por QR"});
    await dialog.getByRole("button",{name:/Validar presença de Joana Recepção/}).click();
    await expect(dialog.getByText("Presença validada. Aponte para a próxima carteirinha.")).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>(window as unknown as {meetingCameraTest:{starts:number}}).meetingCameraTest.starts)).toBe(2);
    expect(previews).toBe(1);
    await page.evaluate(()=>(window as unknown as {meetingCameraTest:{next:()=>void}}).meetingCameraTest.next());
    await expect(dialog.getByRole("button",{name:/Validar presença de Lucas Recepção/})).toBeVisible();
    await page.screenshot({path:testInfo.outputPath("checkin-continuo.png")});
    await dialog.getByRole("button",{name:/Validar presença de Lucas Recepção/}).click();
    await expect(dialog.getByText("Presença validada. Aponte para a próxima carteirinha.")).toBeVisible();
    expect(previews).toBe(2);
    await dialog.getByRole("button",{name:"Concluir recepção / validar manualmente"}).click();
    const meeting=await (await page.request.get("/api/meetings/"+id)).json();
    expect(meeting.attendance.filter((row:{verified:number})=>row.verified)).toHaveLength(2);
    await expect(page.locator(".table-seat[data-present=true]")).toHaveCount(2);
  } finally {
    if (meetingId) await page.request.put("/api/admin/meetings/"+meetingId+"/phase",{headers,data:{phase:"completed",reason:"Encerrar fixture de recepção"}}).catch(()=>{});
    await Promise.all(visitors.map(context=>context.close()));
  }
});
