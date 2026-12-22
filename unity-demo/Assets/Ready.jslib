mergeInto(LibraryManager.library, {
  DriveHKReady: function () {
    window.dispatchEvent(new Event('drivehk-ready'))
  }
})

mergeInto(LibraryManager.library, {
  LiveConnected: function () { return Module.canvas.driveHK ? 1 : 0 },
  LiveRead: function (ptr, capacity) {
    return Module.canvas.driveHK.read(HEAPF32.subarray(ptr >> 2, (ptr >> 2) + capacity))
  },
  LiveGeometry: function (id, pos, uv, tint, indices) {
    var mesh = Module.canvas.driveHK.meshes.get(id)
    HEAPF32.set(mesh.getVerticesData('position'), pos >> 2)
    HEAPF32.set(mesh.getVerticesData('uv'), uv >> 2)
    HEAPF32.set(mesh.getVerticesData('color'), tint >> 2)
    HEAP32.set(mesh.getIndices(), indices >> 2)
  },
  LiveImage: function (id, ptr) {
    HEAPU8.set(Module.canvas.driveHK.image(id), ptr)
  },
  LivePresent: function () {
    Module.canvas.driveHK.present()
  }
})
