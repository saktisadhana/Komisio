// Run only against the local Firebase emulators. No real account, email, or SMS is used.
const assert = require("node:assert/strict");
const { chromium } = require("../modern/node_modules/playwright-core");
const { initializeApp, deleteApp } = require("firebase/app");
const { connectAuthEmulator, getAuth, signInWithEmailAndPassword } = require("firebase/auth");
const { connectFirestoreEmulator, getFirestore, doc, getDoc, setDoc, serverTimestamp } = require("firebase/firestore/lite");

const origin = process.env.KOMISIO_FIREBASE_TEST_URL || "http://127.0.0.1:5184";
const authOrigin = "http://127.0.0.1:9099";
const project = "demo-komisio";
const authAdmin = authOrigin + "/emulator/v1/projects/" + project;
const email = "komisio-" + Date.now() + "@example.test";
const password = "qa-komisio-drawing-24";
const title = "Kabut pagi";

async function authLog(resource) {
  const response = await fetch(authAdmin + "/" + resource);
  assert(response.ok, "Auth Emulator must be running with project demo-komisio.");
  return response.json();
}

async function run() {
  const uri = new URL(origin);
  assert(["localhost","127.0.0.1"].includes(uri.hostname), "This test requires an emulator-backed localhost app.");
  await authLog("oobCodes");
  const browser = await chromium.launch({ channel: "chrome" });
  const contexts = [];
  const errors = [];
  let sdk;
  async function page(width = 390) {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    contexts.push(context);
    const tab = await context.newPage();
    tab.setDefaultTimeout(18000);
    tab.on("pageerror", (error) => errors.push(error.message));
    return tab;
  }
  async function enterEmail(tab) {
    await tab.getByLabel("Email",{ exact:true }).fill(email);
    await tab.getByLabel("Kata sandi").fill(password);
  }
  try {
    const first = await page();
    await first.goto(origin + "/daftar");
    await first.getByLabel("Nama",{ exact:true }).fill("Penggambar QA");
    await enterEmail(first);
    await first.getByRole("button",{name:"Daftar dengan email"}).click();
    await first.getByRole("heading",{name:"Verifikasi email"}).waitFor();
    await first.getByRole("button",{name:"Kirim tautan verifikasi"}).click();
    await first.getByText("Tautan verifikasi dikirim.",{exact:false}).waitFor();
    const { oobCodes } = await authLog("oobCodes");
    const record = oobCodes.find((item) => item.email === email);
    assert(record?.oobCode, "Verification email is available in the Auth Emulator");
    const verified = await fetch(authOrigin + "/identitytoolkit.googleapis.com/v1/accounts:update?key=demo-key", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ oobCode: record.oobCode }),
    });
    assert(verified.ok, "Accept local email verification");
    await first.getByRole("button",{name:"Periksa verifikasi"}).click();
    await first.waitForURL("**/gambar");
    await first.getByRole("button",{name:"Gambar baru"}).click();
    await first.getByLabel("Judul gambar").fill(title);
    await first.getByRole("button",{name:"Buka kanvas"}).click();
    const sheet = first.locator("#sheet");
    await sheet.waitFor();
    const box = await sheet.boundingBox();
    await first.mouse.move(box.x + box.width * .2, box.y + box.height * .3);
    await first.mouse.down();
    await first.mouse.move(box.x + box.width * .7, box.y + box.height * .55,{steps:8});
    await first.mouse.up();
    const pixels = await sheet.evaluate((canvas) => canvas.toDataURL());
    await first.getByRole("button",{name:"Simpan cloud",exact:true}).click();
    await first.getByText("Gambar tersimpan di cloud.",{exact:true}).waitFor();
    await first.getByRole("button",{name:"Simpan cloud",exact:true}).click();
    await first.getByText("Versi ini sudah tersimpan di cloud.",{exact:true}).waitFor();
    const studioUrl = first.url();
    assert(await first.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await first.reload();
    await first.locator("#sheet").waitFor();
    assert.equal(await first.locator("#sheet").evaluate((canvas) => canvas.toDataURL()), pixels);

    const second = await page(1150);
    await second.goto(origin + "/masuk");
    await enterEmail(second);
    await second.getByRole("button",{name:"Masuk dengan email"}).click();
    await second.getByRole("link",{name:new RegExp(title)}).click();
    await second.locator("#sheet").waitFor();
    assert.equal(await second.locator("#sheet").evaluate((canvas) => canvas.toDataURL()), pixels);

    const phone = await page();
    await phone.goto(origin + "/masuk");
    await phone.getByRole("button",{name:"Telepon",exact:true}).click();
    const number = "+1650555" + String(Date.now()).slice(-4);
    await phone.getByLabel("Nomor ponsel").fill(number);
    await phone.getByRole("button",{name:"Kirim kode SMS"}).click();
    await phone.getByLabel("Kode SMS").waitFor();
    const { verificationCodes } = await authLog("verificationCodes");
    const testCode = verificationCodes.find((item) => item.phoneNumber === number)?.code;
    assert(testCode, "OTP issued by the Auth Emulator");
    await phone.getByLabel("Kode SMS").fill(testCode);
    await phone.getByRole("button",{name:"Verifikasi kode"}).click();
    await phone.getByText("Belum ada gambar di cloud",{exact:true}).waitFor();
    await phone.goto(studioUrl);
    await phone.getByRole("heading",{name:"Gambar belum terbuka"}).waitFor();

    const google = await page();
    await google.goto(origin + "/masuk");
    const popupPromise = google.waitForEvent("popup");
    await google.getByRole("button", { name: "Lanjut dengan Google" }).click();
    const popup = await popupPromise;
    await popup.getByText("Add new account", { exact: true }).click();
    await popup.getByRole("button", { name: "Auto-generate user information" }).click();
    await popup.getByRole("button", { name: "Sign in with Google.com", exact: true }).click();
    await google.getByText("Belum ada gambar di cloud", { exact: true }).waitFor();

    const options = { apiKey: "demo-key", authDomain: "demo-komisio.firebaseapp.com", projectId: project };
    sdk = initializeApp(options,"rule-check");
    const sdkAuth = getAuth(sdk);
    connectAuthEmulator(sdkAuth,authOrigin,{disableWarnings:true});
    const db = getFirestore(sdk);
    connectFirestoreEmulator(db,"127.0.0.1",8080);
    const authUser = await signInWithEmailAndPassword(sdkAuth,email,password);
    const uid = authUser.user.uid;
    const info = await getDoc(doc(db,"users",uid,"drawings","1"));
    assert.equal(info.data().revision,1,"Unchanged save keeps one cloud version.");
    await assert.rejects(
      setDoc(doc(db,"users",uid,"drawings","9"),info.data()),
      (error) => error.code === "permission-denied",
      "Rules reject a ninth slot.",
    );
    await assert.rejects(
      setDoc(doc(db,"users",uid),{ name: "Invalid profile", role: "admin", updatedAt: serverTimestamp(), createdAt: serverTimestamp() }),
      (error) => error.code === "permission-denied",
      "Profile schema excludes self-assigned privileges.",
    );
    await second.goto(origin + "/gambar");
    const remaining = 15000 - (Date.now() - info.data().updatedAt.toMillis());
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining + 1000));
    await second.getByRole("button",{name:"Hapus " + title}).click();
    await second.getByRole("dialog").getByRole("button",{name:"Hapus gambar"}).click();
    await second.getByText("Belum ada gambar di cloud",{exact:true}).waitFor();
    assert.equal((await getDoc(doc(db,"users",uid,"drawingData","1"))).exists(),false);
    assert.deepEqual(errors,[]);
    console.log("Lulus: email terverifikasi, Google, OTP emulator, simpan layer lintas perangkat, akun terpisah, slot tetap, simpan tanpa perubahan, dan hapus metadata beserta file.");
  } finally {
    if (sdk) await deleteApp(sdk);
    await Promise.all(contexts.map((context) => context.close()));
    await browser.close();
  }
}
run().catch((error) => { console.error(error); process.exitCode = 1; });
