// The generic CLI remains usable for explicit QA ports. Founder owns 3000.
const args = process.argv.slice(2);
if (args[0] === "dev") {
  let port = process.env.PORT || "3000";
  for (let index = 1; index < args.length && args[index] !== "--"; index++) {
    const argument = args[index];
    if (argument === "--port" || argument === "-p") port = args[++index];
    else if (argument.startsWith("--port=")) port = argument.slice(7);
    else if (argument.startsWith("-p")) port = argument.slice(2);
  }
  if (Number.parseInt(port, 10) === 3000 || port === "") {
    throw new Error("Port 3000 is reserved. Run npm run dev:founder for the Founder server.");
  }
}
// Pin Next's fallback so it cannot silently choose another port.
if (!process.env.PORT) process.env.PORT = "3000";
