using UnityEngine;

[RequireComponent(typeof(Camera))]
public sealed class Junction : MonoBehaviour
{
    void Start()
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        gameObject.AddComponent<LiveRoute>();
#else
        Debug.Log("Use Hodgson → Build Web and launch the browser client to stream route data.");
#endif
    }
}
