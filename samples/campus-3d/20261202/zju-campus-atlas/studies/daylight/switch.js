// Appended to the study entry point, never loaded by the campus page.
const studyPicker=document.getElementById("finishStudy");
if(studyPicker && world){
  const finishes=["ink","off","soft"], initial=finishes.indexOf(entry.get("paint"));
  studyPicker.value=String(initial<0?2:initial);
  world.campusInk.setFinish(Number(studyPicker.value));
  studyPicker.addEventListener("change",()=>{
    world.campusInk.setFinish(Number(studyPicker.value));
    world.invalidate();
  });
  world.invalidate();
}
