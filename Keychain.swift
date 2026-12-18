import Foundation
import Security
let query: [String:Any] = [
 kSecClass as String:kSecClassGenericPassword,
 kSecAttrService as String:"local.elsewhere.music",
 kSecAttrAccount as String:"provider"
]
guard CommandLine.arguments.count == 2 else { exit(1) }
switch CommandLine.arguments[1] {
case "read":
 var q=query
 q[kSecReturnData as String]=true
 var result:CFTypeRef?
 let status=SecItemCopyMatching(q as CFDictionary,&result)
 if status == errSecSuccess, let data=result as? Data { FileHandle.standardOutput.write(data) }
 else if status != errSecItemNotFound {exit(1)}
case "save":
 let data=FileHandle.standardInput.readDataToEndOfFile()
 let attrs=[kSecValueData as String:data]
 let status=SecItemUpdate(query as CFDictionary,attrs as CFDictionary)
 if status == errSecItemNotFound {
  if SecItemAdd(query.merging(attrs){_,b in b} as CFDictionary,nil) != errSecSuccess {exit(1)}
 } else if status != errSecSuccess {exit(1)}
case "forget":
 let status=SecItemDelete(query as CFDictionary)
 if status != errSecSuccess && status != errSecItemNotFound {exit(1)}
default:exit(1)
}
