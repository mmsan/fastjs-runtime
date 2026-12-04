// @id 3bGSJmk8zBbRxtMxyevBfh
import * as openUrl from "../text/open_url.js";



export {run} from "../text/open_url.js";
export const getCmds = ({html}) => {
    return openUrl.getCmds({text: html.replace(/\nSourceURL:.*/,'')});
  };




