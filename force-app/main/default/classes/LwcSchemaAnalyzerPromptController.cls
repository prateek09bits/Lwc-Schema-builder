public with sharing class LwcSchemaAnalyzerPromptController {
    @InvocableMethod(label='Get LWC Data')
    public static List<Response> getLwcData(List<Request> requests) {
        List<Response> responses = new List<Response>();
        String soql =
            'SELECT Id, FilePath, Source ' +
            'FROM LightningComponentResource ' +
            'WHERE FilePath LIKE \'%.js\' OR FilePath LIKE \'%.html\'';
        
        String encodedSoql = EncodingUtil.urlEncode(soql, 'UTF-8');
        
        String endpoint = URL.getOrgDomainUrl().toExternalForm()
            + '/services/data/v59.0/tooling/query/?q=' + encodedSoql;
        
        HttpRequest req = new HttpRequest();
        req.setEndpoint(endpoint);
        req.setMethod('GET');
        req.setHeader('Authorization', 'Bearer ' + UserInfo.getSessionId());
        req.setHeader('Content-Type', 'application/json');
        
        Http http = new Http();
        HttpResponse res = http.send(req);
        
        if (res.getStatusCode() != 200) {
            throw new CalloutException(
                'Tooling API Error: ' + res.getStatusCode() + ' ' + res.getBody()
            );
        }
        
        Map<String, Object> response = (Map<String, Object>) JSON.deserializeUntyped(res.getBody());
        
        List<Object> records = (List<Object>) response.get('records');
        List<LwcResourceWrapper> results = new List<LwcResourceWrapper>();
        
        for (Object obj : records) {
            Map<String, Object> rec = (Map<String, Object>) obj;
            
            LwcResourceWrapper w = new LwcResourceWrapper();
            w.id = (String) rec.get('Id');
            w.filePath = (String) rec.get('FilePath');
            w.source = (String) rec.get('Source');
            
            results.add(w);
        }
        Response output = new Response();
        output.Prompt = JSON.serialize(results);
        responses.add(output);
        return responses;
    }
    
    public class Request {
        @InvocableVariable
        public String data;
    }
    public class Response {
        @InvocableVariable
        public String Prompt;
    }
    public class LwcResourceWrapper {
        @InvocableVariable public String id;
        @InvocableVariable public String filePath;
        @InvocableVariable public String source;
    }
}