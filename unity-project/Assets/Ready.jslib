mergeInto(LibraryManager.library, {
  LiveRead: function (ptr, capacity) {
    return Module.canvas.hodgson.read(HEAPF32.subarray(ptr >> 2, (ptr >> 2) + capacity))
  },
  LiveSurveySize: function () {
    return Module.canvas.hodgson.survey.length
  },
  LiveSurvey: function (ptr) {
    HEAPU8.set(Module.canvas.hodgson.survey, ptr)
    Module.canvas.hodgson.survey = null
  },
  LiveImage: function (id, ptr) {
    HEAPU8.set(Module.canvas.hodgson.image(id), ptr)
  },
  LivePresent: function () {
    Module.canvas.hodgson.present()
  }
})

mergeInto(LibraryManager.library, {
  BindPhysics: function (tick, ptr) {
    Module.canvas.hodgson.physics = function (op, values) {
      HEAPF64.set(values, ptr >> 3)
      {{{ makeDynCall('vi', 'tick') }}}(op)
      values.set(HEAPF64.subarray(ptr >> 3, (ptr >> 3) + values.length))
    }
  }
})
