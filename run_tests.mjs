import { execSync } from "child_process";
const result = execSync("npm test -- --reporter=verbose 2>&1", {
  cwd: "C:\\Users\\Testing\\Desktop\\Major_Project\\Frontend\\mortgage_ui",
  encoding: "utf8",
  timeout: 120000,
});
console.log(result);
