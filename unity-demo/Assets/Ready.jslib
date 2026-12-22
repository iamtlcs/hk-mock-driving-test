mergeInto(LibraryManager.library, {
  LiveRead: function (ptr, capacity) {
    return Module.canvas.driveHK.read(HEAPF32.subarray(ptr >> 2, (ptr >> 2) + capacity))
  },
  LiveGeometry: function (id, pos, uv, tint, indices) {
    var mesh = Module.canvas.driveHK.meshes.get(id)
    HEAPF32.set(mesh.position, pos >> 2)
    HEAPF32.set(mesh.uv, uv >> 2)
    HEAPF32.set(mesh.color, tint >> 2)
    HEAP32.set(mesh.indices, indices >> 2)
  },
  LiveImage: function (id, ptr) {
    HEAPU8.set(Module.canvas.driveHK.image(id), ptr)
  },
  LivePresent: function () {
    Module.canvas.driveHK.present()
  }
})

mergeInto(LibraryManager.library, {
  BindPhysics: function (tick, ptr) {
    Module.canvas.driveHK.physics = function (op, values) {
      HEAPF64.set(values, ptr >> 3)
      {{{ makeDynCall('vi', 'tick') }}}(op)
      values.set(HEAPF64.subarray(ptr >> 3, (ptr >> 3) + values.length))
    }
  }
})
