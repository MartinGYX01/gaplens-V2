import {emptyCreatorWorkflow,parseCreatorWorkflow,type CreatorWorkflowState} from '@gaplens/core';
export const CREATOR_WORKFLOW_KEY='gaplens:creator-workflow:v1';
export function readCreatorWorkflow(){try{const raw=localStorage.getItem(CREATOR_WORKFLOW_KEY);return {state:raw?parseCreatorWorkflow(JSON.parse(raw)):emptyCreatorWorkflow(),warning:''};}catch{return {state:emptyCreatorWorkflow(),warning:'Creator settings could not be read. The saved data has not been replaced.'};}}
export function saveCreatorWorkflow(value:CreatorWorkflowState){const safe=parseCreatorWorkflow(value);localStorage.setItem(CREATOR_WORKFLOW_KEY,JSON.stringify(safe));window.dispatchEvent(new Event('gaplens:creator-workflow'));return safe;}
